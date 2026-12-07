const SVG_NS = "http://www.w3.org/2000/svg";
const svg = document.querySelector("#bridgeSvg");
const stage = document.querySelector("#stage");
const layers = {
  nodes: document.querySelector("#nodesLayer"),
  members: document.querySelector("#membersLayer"),
  car: document.querySelector("#carLayer"),
  forces: document.querySelector("#forceLabelsLayer"),
};

// Six deck joints and six lower-chord joints. Geometry is in metres for analysis.
const nodes = [];
for (let i = 0; i < 6; i++) nodes.push({ id: `d${i}`, x: 190 + i * 104, y: 362, m: i, deck: true });
for (let i = 0; i < 6; i++) nodes.push({ id: `b${i}`, x: 190 + i * 104, y: 262, m: i, deck: false });
const nodeById = Object.fromEntries(nodes.map((n) => [n.id, n]));
const materials = {
  steel: { name: "Steel beam", color: "#314d63", E: 200e6, A: 0.01, tension: 500, compression: 500, dash: "" },
  light: { name: "Light beam", color: "#e69a40", E: 70e6, A: 0.005, tension: 150, compression: 150, dash: "" },
  cable: { name: "Cable", color: "#bf5260", E: 160e6, A: 0.002, tension: 250, compression: 8, dash: "8 5" },
};
const state = {
  members: [],
  selectedType: null,
  firstNode: null,
  erasing: false,
  running: false,
  timer: null,
  lastResults: null,
  runResults: [],
  toastTimer: null,
  governingCase: null,
};
const $ = (selector) => document.querySelector(selector);
const make = (tag, attrs = {}) => {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
  return element;
};

function toast(message, type = "") {
  const el = $("#toast");
  el.textContent = message;
  el.className = `toast show ${type}`;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => el.classList.remove("show"), 3000);
}
function setMode(text, mode = "") {
  $("#statusChip b").textContent = text;
  $("#statusChip").className = `status-chip ${mode}`;
}
function getNodePoint(event) {
  const id = event.target.closest("[data-node]")?.dataset.node;
  return id ? nodeById[id] : null;
}

function render() {
  layers.members.replaceChildren();
  layers.nodes.replaceChildren();
  layers.forces.replaceChildren();
  for (const member of state.members) {
    const a = nodeById[member.a], b = nodeById[member.b], material = materials[member.type];
    let shape;
    if (member.type === "cable") {
      shape = make("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: `member-line member-cable${state.erasing ? " erase-target" : ""}`, stroke: material.color, "stroke-dasharray": material.dash });
    } else {
      const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy), halfWidth = member.type === "steel" ? 5 : 3.5;
      const offsetX = -dy / length * halfWidth, offsetY = dx / length * halfWidth;
      const points = [
        [a.x + offsetX, a.y + offsetY],
        [b.x + offsetX, b.y + offsetY],
        [b.x - offsetX, b.y - offsetY],
        [a.x - offsetX, a.y - offsetY],
      ].map((point) => point.join(",")).join(" ");
      shape = make("polygon", { points, class: `member-beam${state.erasing ? " erase-target" : ""}`, fill: material.color });
    }
    shape.setAttribute("data-member-id", member.id);
    shape.setAttribute("tabindex", state.erasing ? "0" : "-1");
    shape.setAttribute("role", "button");
    shape.setAttribute("aria-label", `${material.name}${state.erasing ? ", click to erase" : ""}`);
    shape.addEventListener("click", (event) => { if (state.running) return; event.stopPropagation(); if (state.erasing) removeMember(member.id); });
    shape.addEventListener("keydown", (event) => {
      if (state.erasing && ["Delete", "Backspace", "Enter", " "].includes(event.key)) {
        event.preventDefault();
        removeMember(member.id);
      }
    });
    layers.members.append(shape);
  }
  // Pin and roller support symbols, anchored under the end deck joints.
  for (const [x, label] of [[190, "Pin support"], [710, "Roller support"]]) {
    layers.nodes.append(make("path", { d: `M${x} 370 l-13 18 h26 z`, class: "support", "aria-label": label }));
  }
  for (const node of nodes) {
    const group = make("g", { class: `node-group ${state.firstNode === node.id ? "node-selected" : ""}`, "data-node": node.id, tabindex: 0, role: "button", "aria-label": `${node.deck ? "Deck" : "Truss"} joint ${node.m + 1}` });
    group.append(make("circle", { cx: node.x, cy: node.y, r: 14, class: "node-hit" }));
    group.append(make("circle", { cx: node.x, cy: node.y, r: 5.5, class: node.deck ? "node-dot deck-node" : "node-dot" }));
    group.addEventListener("click", onNodeClick);
    group.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onNodeClick(event); } });
    layers.nodes.append(group);
  }
  $("#memberCount").textContent = state.members.length;
  $("#emptyHint").classList.toggle("hidden", state.members.length > 0);
  const eraseButton = $("#eraseButton");
  eraseButton.disabled = (state.members.length === 0 && !state.erasing) || state.running;
  eraseButton.classList.toggle("active", state.erasing);
  eraseButton.setAttribute("aria-pressed", String(state.erasing));
  refreshAnalysis();
}
function onNodeClick(event) {
  if (state.running) return;
  const node = getNodePoint(event);
  if (!node) return;
  if (!state.selectedType) { toast("Choose a member from the palette first."); return; }
  if (!state.firstNode) {
    state.firstNode = node.id;
    setMode("Choose second joint", "building");
    render();
    return;
  }
  const start = state.firstNode;
  if (start === node.id) { state.firstNode = null; setMode("Build mode"); render(); return; }
  if (state.members.some((m) => (m.a === start && m.b === node.id) || (m.a === node.id && m.b === start))) {
    toast("Those joints already have a member. Click an existing member to remove it.", "warning");
    state.firstNode = null; render(); return;
  }
  state.members.push({ id: crypto.randomUUID?.() || String(Date.now() + Math.random()), a: start, b: node.id, type: state.selectedType });
  state.firstNode = null;
  setMode("Build mode");
  render();
}
function selectMaterial(type) {
  if (state.running) return;
  state.erasing = false;
  state.selectedType = type;
  state.firstNode = null;
  document.querySelectorAll(".member-card").forEach((el) => el.classList.toggle("active", el.dataset.member === type));
  setMode(`${materials[type].name} selected`, "building");
  toast(`Select two joints to place a ${materials[type].name.toLowerCase()}.`);
  render();
}
function removeMember(id) {
  state.members = state.members.filter((member) => member.id !== id);
  render();
}
function setEraseMode(active) {
  if (state.running) return;
  state.erasing = active;
  state.firstNode = null;
  if (active) {
    state.selectedType = null;
    document.querySelectorAll(".member-card").forEach((el) => el.classList.remove("active"));
    setMode("Erase mode: click a member", "erasing");
    toast("Click a beam or cable to erase it. Press Escape to exit.");
  } else {
    setMode("Build mode");
  }
  render();
}

// Linear-elastic 2D truss stiffness solver;  unit is kN and length unit is m.
function solve(loadNodeId) {
  const dofCount = nodes.length * 2;
  const K = Array.from({ length: dofCount }, () => Array(dofCount).fill(0));
  const load = Array(dofCount).fill(0);
  load[nodes.findIndex((n) => n.id === loadNodeId) * 2 + 1] = 100;
  const index = (id) => nodes.findIndex((node) => node.id === id) * 2;
  for (const member of state.members) {
    const a = nodeById[member.a], b = nodeById[member.b], material = materials[member.type];
    const dx = (b.x - a.x) / 104, dy = (b.y - a.y) / 100;
    const length = Math.hypot(dx, dy), c = dx / length, s = dy / length;
    const k = material.E * material.A / length;
    const matrix = [[c*c, c*s, -c*c, -c*s], [c*s, s*s, -c*s, -s*s], [-c*c, -c*s, c*c, c*s], [-c*s, -s*s, c*s, s*s]];
    const ids = [index(member.a), index(member.a)+1, index(member.b), index(member.b)+1];
    for (let r = 0; r < 4; r++) for (let col = 0; col < 4; col++) K[ids[r]][ids[col]] += matrix[r][col] * k;
  }
  // Left pin: x,y fixed. Right roller: y fixed. All other DOFs are free.
  const fixed = new Set([index("d0"), index("d0") + 1, index("d5") + 1]);
  const free = Array.from({ length: dofCount }, (_, i) => i).filter((i) => !fixed.has(i));
  const reduced = free.map((r) => free.map((c) => K[r][c]));
  const rhs = free.map((i) => load[i]);
  const solved = gaussianSolve(reduced, rhs);
  const displacement = Array(dofCount).fill(0);
  free.forEach((dof, i) => displacement[dof] = solved[i]);
  const residual = K.map((row, i) => row.reduce((sum, value, j) => sum + value * displacement[j], 0) - load[i]);
    const memberForces = state.members.map((member) => {
    const a = nodeById[member.a], b = nodeById[member.b], material = materials[member.type];
    const dx = (b.x - a.x) / 104, dy = (b.y - a.y) / 100;
    const length = Math.hypot(dx, dy), c = dx / length, s = dy / length;
    const extension =
      c * (displacement[index(member.b)] - displacement[index(member.a)]) +
      s * (displacement[index(member.b) + 1] - displacement[index(member.a) + 1]);

    return { member, force: material.E * material.A / length * extension };
  });

  return {
    reactions: {
      leftX: residual[index("d0")],
      leftY: residual[index("d0") + 1],
      rightY: residual[index("d5") + 1],
    },
    memberForces,
  };
}
function gaussianSolve(matrix, vector) {
  const n = vector.length, a = matrix.map((row, i) => [...row, vector[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
    if (Math.abs(a[pivot][col]) < 1e-8) throw new Error("unstable");
    [a[col], a[pivot]] = [a[pivot], a[col]];
    const divisor = a[col][col];
    for (let j = col; j <= n; j++) a[col][j] /= divisor;
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = a[row][col];
      if (!factor) continue;
      for (let j = col; j <= n; j++) a[row][j] -= factor * a[col][j];
    }
  }
  return a.map((row) => row[n]);
}
function validateDesign() {
  if (!state.members.length) return "Add members to connect the joints and supports.";
  const adjacency = Object.fromEntries(nodes.map((n) => [n.id, []]));
  for (const m of state.members) { adjacency[m.a].push(m.b); adjacency[m.b].push(m.a); }
  const used = nodes.filter((n) => adjacency[n.id].length);
  const visited = new Set();
  const stack = used.length ? [used[0].id] : [];
  while (stack.length) { const id = stack.pop(); if (visited.has(id)) continue; visited.add(id); stack.push(...adjacency[id]); }
  if (used.some((n) => !visited.has(n.id))) return "Some members are disconnected. Connect every part of the bridge into one structure.";
  if (!adjacency.d0.length || !adjacency.d5.length) return "Connect the bridge deck to both ground supports.";
  for (let i = 0; i < 6; i++) if (adjacency[`d${i}`].length === 0) return `Deck joint ${i + 1} is unsupported. Add a member connected to it.`;
  try { for (let i = 0; i < 6; i++) solve(`d${i}`); }
  catch { return "This layout is structurally unstable. Add triangles and connect all joints to both supports."; }
  return "";
}
function refreshAnalysis() {
  const invalid = state.members.length ? validateDesign() : "";
  const title = $("#analysisTitle"), icon = $("#analysisIcon"), button = $("#runButton");
  if (state.running) { title.textContent = "Test in progress"; icon.textContent = "↻"; icon.className = "analysis-icon running"; }
  else if (state.lastResults?.failed) { title.textContent = "Bridge failed"; icon.textContent = "!"; icon.className = "analysis-icon danger"; }
  else if (state.lastResults?.complete) { title.textContent = "Bridge held!"; icon.textContent = "✓"; icon.className = "analysis-icon success"; }
  else if (!state.members.length) { title.textContent = "Ready to build"; icon.textContent = "○"; icon.className = "analysis-icon"; }
  else if (invalid) { title.textContent = "Needs attention"; icon.textContent = "!"; icon.className = "analysis-icon warning"; }
  else { title.textContent = "Ready to test"; icon.textContent = "✓"; icon.className = "analysis-icon success"; }
  button.disabled = state.running;
  $("#downloadButton").disabled = state.running || !state.lastResults;
  if (!state.running && state.members.length) {
    const checks = $("#checks");
    checks.innerHTML = `<div class="${state.members.length ? "done" : ""}"><span class="check-dot"></span><p>${state.members.length} member${state.members.length === 1 ? "" : "s"} placed</p></div><div class="${adjacentToSupport("d0") && adjacentToSupport("d5") ? "done" : ""}"><span class="check-dot"></span><p>Connect both supports</p></div><div class="${!invalid ? "done" : ""}"><span class="check-dot"></span><p>${invalid || "Truss is stable"}</p></div>`;
  }
  $("#buildSummary").classList.toggle("hidden", Boolean(state.lastResults));
  $("#resultsPanel").classList.toggle("hidden", !state.lastResults);
}
function adjacentToSupport(id) { return state.members.some((m) => m.a === id || m.b === id); }
function showResults(result, loadNodeId) {
  state.lastResults = result;
  const n = nodeById[loadNodeId];
  $("#carPosition").textContent = n.deck ? `Deck joint ${n.m + 1}` : "—";
  $("#reactions").innerHTML = `<div><span>Left support · vertical</span><strong>${result.reactions.leftY.toFixed(1)} kN ↑</strong></div><div><span>Right support · vertical</span><strong>${result.reactions.rightY.toFixed(1)} kN ↑</strong></div><div><span>Left support · horizontal</span><strong>${result.reactions.leftX.toFixed(1)} kN</strong></div>`;
  $("#memberResults").innerHTML = result.memberForces.map(({ member, force }) => `<div class="force-row"><span class="force-key"><i style="background:${materials[member.type].color}"></i>${materials[member.type].name}</span><strong class="${force >= 0 ? "tension" : "compression"}">${Math.abs(force).toFixed(1)} kN ${force >= 0 ? "T" : "C"}</strong></div>`).join("");
  drawForceLabels(result);
  $("#carPosition").textContent = `Deck joint ${nodeById[loadNodeId].m + 1}`;
  refreshAnalysis();
}
function drawForceLabels(result) {
  layers.forces.replaceChildren();
  for (const [id, label, value] of [["d0", "Rₗ", result.reactions.leftY], ["d5", "Rᵣ", result.reactions.rightY]]) {
    const n = nodeById[id];
    const g = make("g", { class: "force-label" });
    g.append(make("rect", { x: n.x - 25, y: n.y - 48, width: 50, height: 23, rx: 7 }));
    const t = make("text", { x: n.x, y: n.y - 32, "text-anchor": "middle" }); t.textContent = `${label} ${value.toFixed(0)}`; g.append(t); layers.forces.append(g);
  }
}
function drawCar(nodeId) {
  layers.car.replaceChildren();
  const n = nodeById[nodeId], g = make("g", { transform: `translate(${n.x - 23} ${n.y - 39})`, class: "car" });
  g.append(make("rect", { x: 0, y: 6, width: 46, height: 20, rx: 6 }));
  g.append(make("path", { d: "M9 6 15 0h15l8 6Z" }));
  g.append(make("circle", { cx: 11, cy: 28, r: 4 })); g.append(make("circle", { cx: 35, cy: 28, r: 4 }));
  const weight = make("text", { x: 23, y: -7, "text-anchor": "middle" }); weight.textContent = "100 kN ↓"; g.append(weight);
  layers.car.append(g);
}
function startRun() {
  if (state.running) return;
  if (!state.members.length) { toast("Build a bridge first. Try the sample bridge to see how it works.", "warning"); return; }
  const issue = validateDesign();
  if (issue) { toast(issue, "warning"); $("#analysisTitle").textContent = "Needs attention"; return; }
  state.running = true; state.lastResults = null; state.runResults = []; state.runIndex = 0; state.governingCase = null;
  setMode("Car crossing", "running");
  $("#runButton span").textContent = "Testing…";
  $("#runButton svg").innerHTML = '<path d="M7 5h4v14H7zM14 5h4v14h-4z"/>';
  refreshAnalysis();
  runStep();
}
function runStep() {
  if (state.runIndex >= 6) {
    finishRun(true);
    return;
  }

  const nodeId = `d${state.runIndex}`;
  let result;

  try {
    result = solve(nodeId);
  } catch {
    finishRun(false, "The structure became unstable during the test.");
    return;
  }

  const magnitude = maximumMemberForce(result);
  if (
    !state.governingCase ||
    magnitude > maximumMemberForce(state.governingCase.result)
  ) {
    state.governingCase = { result, loadNodeId: nodeId };
  }

  drawCar(nodeId);
  const failed = result.memberForces.find(
    ({ member, force }) =>
      force > materials[member.type].tension + 1e-5 ||
      -force > materials[member.type].compression + 1e-5
  );

  state.runResults.push({
    loadStep: state.runIndex + 1,
    loadNodeId: nodeId,
    reactions: result.reactions,
    memberForces: result.memberForces.map(({ member, force }) => ({
      id: member.id,
      type: member.type,
      a: member.a,
      b: member.b,
      force,
      failed: failed?.member.id === member.id,
    })),
  });

  showResults({ ...result, failed: Boolean(failed), complete: false }, nodeId);

  if (failed) {
    const type = forceType(failed.force);
    finishRun(
      false,
      `Bridge failed at deck joint ${state.runIndex + 1}: ${materials[failed.member.type].name} exceeded its ${type} limit (${Math.abs(failed.force).toFixed(1)} kN).`,
      failed
    );
    return;
  }

  state.runIndex++;
  state.timer = setTimeout(runStep, 850);
}
function forceType(force) { return force >= 0 ? "tension" : "compression"; }
function maximumMemberForce(result) {
  return Math.max(
    0,
    ...result.memberForces.map(({ force }) => Math.abs(force))
  );
}
function finishRun(
  success,
  message = "Bridge held the 100 kN car load across the span.",
  failedMember = null
) {
  clearTimeout(state.timer);
  state.running = false;

  if (failedMember) {
    if (state.lastResults) {
      state.lastResults.failed = true;
      state.lastResults.memberForces = state.lastResults.memberForces.map(
        (entry) => ({
          ...entry,
          failed: entry.member.id === failedMember.member.id,
        })
      );
      showResults(state.lastResults, `d${state.runIndex}`);
    }
    toast(message, "error");
  } else if (success) {
    if (state.governingCase) {
      showResults(
        { ...state.governingCase.result, failed: false, complete: true },
        state.governingCase.loadNodeId
      );
    } else if (state.lastResults) {
      state.lastResults.complete = true;
    }

    refreshAnalysis();
    toast(message, "success");
  } else {
    state.lastResults = null;
    refreshAnalysis();
    toast(message, "error");
  }

  setMode(success ? "Test complete" : "Test stopped", success ? "success" : "error");
  $("#runButton span").textContent = "Test bridge";
  $("#runButton svg").innerHTML = '<path d="M8 5v14l11-7z"/>';
  $("#runButton").disabled = false;
}
function csvCell(value) {
  if (typeof value === "number") return String(value);
  return `"${String(value ?? "").replaceAll('"', '""')}"`;
}
function downloadResults() {
  if (state.running || !state.lastResults || !state.runResults.length) return;
  const outcome = state.lastResults.failed ? "Failed" : state.lastResults.complete ? "Passed" : "Incomplete";
  const header = [
    "Test outcome", "Load step", "Car position",
    "Left support horizontal reaction (kN)", "Left support vertical reaction (kN)", "Right support vertical reaction (kN)",
    "Member ID", "Member type", "Start joint", "End joint", "Member force (kN)", "Force type", "Capacity limit (kN)", "Member status",
  ];
  const rows = state.runResults.flatMap((step) => step.memberForces.map((entry) => {
    const tension = entry.force >= 0;
    const capacity = tension ? materials[entry.type].tension : materials[entry.type].compression;
    return [
      outcome, step.loadStep, `Deck joint ${nodeById[step.loadNodeId].m + 1}`,
      step.reactions.leftX, step.reactions.leftY, step.reactions.rightY,
      entry.id, materials[entry.type].name, entry.a, entry.b, entry.force,
      tension ? "Tension" : "Compression", capacity, entry.failed ? "Exceeded limit" : "Within limit",
    ];
  }));
  const csv = `\uFEFF${[header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "bridge-test-results.csv";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
function reset() {
  clearTimeout(state.timer);
  state.members = [];
  state.running = false;
  state.lastResults = null;
  state.runResults = [];
  state.governingCase = null;
  state.selectedType = null;
  state.firstNode = null;
  state.erasing = false;
  layers.car.replaceChildren(); layers.forces.replaceChildren();
  document.querySelectorAll(".member-card").forEach((el) => el.classList.remove("active"));
  $("#runButton span").textContent = "Test bridge"; $("#runButton svg").innerHTML = '<path d="M8 5v14l11-7z"/>';
  setMode("Build mode"); render(); toast("Bridge reset. Start a new design.");
}
function loadSample() {
  if (state.running) return;
  const members = [];
  const add = (a, b) => members.push({ id: `sample-${members.length}`, a, b, type: "steel" });
  for (let i = 0; i < 5; i++) { add(`d${i}`, `d${i+1}`); add(`b${i}`, `b${i+1}`); }
  for (let i = 0; i < 6; i++) add(`d${i}`, `b${i}`);
  for (let i = 0; i < 5; i++) { if (i % 2 === 0) add(`b${i}`, `d${i+1}`); else add(`d${i}`, `b${i+1}`); }
  state.members = members;
  state.lastResults = null;
  state.runResults = [];
  state.governingCase = null;
  state.selectedType = null;
  state.firstNode = null;
  state.erasing = false;
  document.querySelectorAll(".member-card").forEach((el) => el.classList.remove("active"));
  render(); toast("Sample truss loaded. Press Test bridge to run the 100 kN car across.", "success");
}

document.querySelectorAll(".member-card").forEach((card) => {
  card.addEventListener("click", () => selectMaterial(card.dataset.member));
  card.draggable = true;
  card.addEventListener("dragstart", (event) => { event.dataTransfer.setData("text/member-type", card.dataset.member); selectMaterial(card.dataset.member); });
});
stage.addEventListener("dragover", (event) => event.preventDefault());
stage.addEventListener("drop", (event) => {
  event.preventDefault();
  const type = event.dataTransfer.getData("text/member-type");
  const target = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-node]");
  if (type && target) { selectMaterial(type); target.dispatchEvent(new MouseEvent("click", { bubbles: true })); }
});
$("#runButton").addEventListener("click", startRun);
$("#resetButton").addEventListener("click", reset);
$("#downloadButton").addEventListener("click", downloadResults);
$("#eraseButton").addEventListener("click", () => setEraseMode(!state.erasing));
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && state.erasing) setEraseMode(false);
});
const sampleButton = document.createElement("button");
sampleButton.type = "button"; sampleButton.className = "sample-button"; sampleButton.innerHTML = "<span>✦</span> Load sample bridge";
sampleButton.addEventListener("click", loadSample); document.querySelector(".palette").append(sampleButton);
render();
