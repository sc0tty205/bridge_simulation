(() => {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.querySelector("#bridgeSvg");
  const stage = document.querySelector("#stage");
  const membersLayer = document.querySelector("#membersLayer");
  const nodesLayer = document.querySelector("#nodesLayer");
  const previewLayer = document.querySelector("#previewLayer");
  const carLayer = document.querySelector("#carLayer");
  const $ = (selector) => document.querySelector(selector);
  const supports = [{ id: "left", x: 150, y: 390 }, { id: "right", x: 750, y: 390 }];
  const directions = {
    horizontal: { angle: 0, dx: 1, dy: 0, label: "horizontal" },
    vertical: { angle: -Math.PI / 2, dx: 0, dy: -1, label: "vertical" },
    "diagonal-up": { angle: -Math.PI / 4, dx: Math.SQRT1_2, dy: -Math.SQRT1_2, label: "diagonal up" },
    "diagonal-down": { angle: Math.PI / 4, dx: Math.SQRT1_2, dy: Math.SQRT1_2, label: "diagonal down" },
  };
  const state = { nodes: [], members: [], history: [], nextId: 1, drawing: null, draggingNode: null, toastTimer: 0, testTimer: 0, running: false };
  const make = (tag, attrs = {}) => {
    const el = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, value));
    return el;
  };
  function saveHistory() {
    state.history.push(JSON.stringify({ nodes: state.nodes, members: state.members }));
    if (state.history.length > 40) state.history.shift();
  }
  function toast(message, kind = "") {
    const el = $("#toast"); el.textContent = message; el.className = `toast show ${kind}`;
    clearTimeout(state.toastTimer); state.toastTimer = setTimeout(() => el.classList.remove("show"), 2800);
  }
  function setStatus(message, active = false) {
    $("#statusText").textContent = message;
    $("#statusDot").classList.toggle("active", active);
  }
  function pointFromEvent(event) {
    const p = svg.createSVGPoint(); p.x = event.clientX; p.y = event.clientY;
    const matrix = svg.getScreenCTM();
    return matrix ? p.matrixTransform(matrix.inverse()) : { x: 450, y: 250 };
  }
  function nearNode(point, except = null, radius = 23) {
    return state.nodes.find((node) => node.id !== except && Math.hypot(node.x - point.x, node.y - point.y) < radius) || null;
  }
  function supportAt(point) {
    return supports.find((support) => Math.abs(point.x - support.x) < 27 && Math.abs(point.y - 362) < 44) || null;
  }
  function nodeAt(point) {
    const close = nearNode(point, null, 25);
    if (close) return close;
    const support = supportAt(point);
    if (support) {
      let node = state.nodes.find((item) => item.support === support.id);
      if (!node) { node = { id: `n${state.nextId++}`, x: support.x, y: 362, support: support.id }; state.nodes.push(node); }
      return node;
    }
    return null;
  }
  function onCanvas(point) { return point.x >= 28 && point.x <= 872 && point.y >= 28 && point.y <= 395; }
  function addJoint(point) {
    if (!onCanvas(point)) return;
    const support = supportAt(point);
    const snap = nearNode(point, null, 24);
    if (snap) { toast("There is already a joint there.", "warning"); return; }
    saveHistory();
    state.nodes.push({ id: `n${state.nextId++}`, x: support ? support.x : point.x, y: support ? 362 : point.y, support: support?.id || null });
    state.nodes = mergeDuplicateNodes(state.nodes);
    render(); toast(support ? `Joint placed on the ${support.id} support.` : "Joint placed. Add a beam from this point.", "success");
    setStatus("Choose a beam and start from a joint", true);
  }
  function mergeDuplicateNodes(nodes) { const seen = new Set(); return nodes.filter((node) => { if (seen.has(node.id)) return false; seen.add(node.id); return true; }); }
  function snapAngle(start, point, direction) {
    const def = directions[direction];
    const dx = point.x - start.x, dy = point.y - start.y;
    const length = Math.max(34, Math.hypot(dx, dy));
    let sign = 1;
    if (direction === "horizontal" && dx < 0) sign = -1;
    if (direction === "vertical" && dy > 0) sign = -1;
    if ((direction === "diagonal-up" || direction === "diagonal-down") && dx < 0) sign = -1;
    return { x: start.x + def.dx * length * sign, y: start.y + def.dy * length * sign };
  }
  function beginBeam(type, start, point) {
    const origin = start?.id ? start : nodeAt(start);
    if (!origin) { toast("Start every beam at an existing joint or support.", "warning"); setStatus("Place a joint first"); return; }
    state.drawing = { type, startId: origin.id, point: point || { x: origin.x + 100, y: origin.y } };
    setStatus(`Drag the ${directions[type].label} beam end to a joint or open point`, true);
    renderPreview();
  }
  function finishBeam(point) {
    if (!state.drawing) return;
    const drawing = state.drawing;
    const start = state.nodes.find((node) => node.id === drawing.startId);
    if (!start) { state.drawing = null; renderPreview(); return; }
    const endPoint = snapAngle(start, point, drawing.type);
    if (!onCanvas(endPoint)) { toast("Keep the beam inside the bridge span.", "warning"); state.drawing = null; renderPreview(); return; }
    let end = nearNode(endPoint, start.id, 26);
    const endSupport = supportAt(endPoint);
    if (!end && endSupport) end = state.nodes.find((node) => node.support === endSupport.id) || { id: `n${state.nextId++}`, x: endSupport.x, y: 362, support: endSupport.id };
    if (!end) end = { id: `n${state.nextId++}`, x: endPoint.x, y: endPoint.y, support: null };
    if (end.id === start.id || Math.hypot(end.x - start.x, end.y - start.y) < 30) { toast("Move the beam tip farther from its starting joint.", "warning"); state.drawing = null; renderPreview(); return; }
    const already = state.members.some((member) => (member.a === start.id && member.b === end.id) || (member.a === end.id && member.b === start.id));
    if (already) { toast("Those two joints already have a beam.", "warning"); state.drawing = null; renderPreview(); return; }
    saveHistory();
    if (!state.nodes.some((node) => node.id === end.id)) state.nodes.push(end);
    state.members.push({ id: `m${state.nextId++}`, a: start.id, b: end.id, type: drawing.type });
    state.drawing = null; state.running = false; $("#testResult").classList.add("hidden"); render();
    toast("Beam connected tip to tip.", "success"); setStatus("Bridge build mode", true);
  }
  function renderPreview() {
    previewLayer.replaceChildren();
    if (!state.drawing) return;
    const start = state.nodes.find((node) => node.id === state.drawing.startId); if (!start) return;
    const end = snapAngle(start, state.drawing.point, state.drawing.type);
    const g = make("g", { class: "beam-preview-group", "pointer-events": "none" });
    g.append(make("line", { x1: start.x, y1: start.y, x2: end.x, y2: end.y, class: "beam-shadow" }));
    g.append(make("line", { x1: start.x, y1: start.y, x2: end.x, y2: end.y, class: "beam-core preview-beam" }));
    g.append(make("circle", { cx: end.x, cy: end.y, r: 10, class: "preview-tip" })); previewLayer.append(g);
  }
  function render() {
    membersLayer.replaceChildren(); nodesLayer.replaceChildren();
    for (const member of state.members) {
      const a = state.nodes.find((n) => n.id === member.a), b = state.nodes.find((n) => n.id === member.b); if (!a || !b) continue;
      const g = make("g", { class: "member-group", tabindex: "0", role: "button", "aria-label": `Remove ${directions[member.type].label} beam`, "data-member": member.id });
      g.append(make("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: "beam-shadow" }));
      g.append(make("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: "beam-core" }));
      g.append(make("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: "beam-highlight" }));
      g.addEventListener("click", () => removeMember(member.id));
      g.addEventListener("keydown", (event) => { if (event.key === "Delete" || event.key === "Backspace") removeMember(member.id); });
      membersLayer.append(g);
    }
    for (const node of state.nodes) {
      const g = make("g", { class: `joint-group${node.support ? " supported-joint" : ""}`, "data-node": node.id, tabindex: "0", role: "button", "aria-label": `${node.support || "Bridge"} joint` });
      g.append(make("circle", { cx: node.x, cy: node.y, r: 18, class: "joint-hit" }));
      g.append(make("circle", { cx: node.x, cy: node.y, r: 10, class: "joint-outer" }));
      g.append(make("circle", { cx: node.x, cy: node.y, r: 4, class: "joint-center" }));
      g.addEventListener("pointerdown", onNodePointerDown);
      g.addEventListener("click", (event) => { if (event.detail === 0 && state.selectedBeam) beginBeam(state.selectedBeam, node, { x: node.x + 90, y: node.y }); });
      nodesLayer.append(g);
    }
    renderPreview(); updateInspector();
    $("#emptyHint").classList.toggle("hidden", state.nodes.length > 0);
    $("#undoButton").disabled = !state.history.length || state.running;
  }
  function onNodePointerDown(event) {
    if (event.button !== 0 || state.running) return;
    const id = event.currentTarget.dataset.node;
    if (state.selectedBeam) {
      event.preventDefault(); const node = state.nodes.find((n) => n.id === id); beginBeam(state.selectedBeam, node, pointFromEvent(event));
      svg.setPointerCapture?.(event.pointerId); return;
    }
    event.preventDefault(); state.draggingNode = { id, pointerId: event.pointerId, moved: false };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }
  svg.addEventListener("pointermove", (event) => {
    const point = pointFromEvent(event);
    if (state.drawing) { state.drawing.point = point; renderPreview(); }
    if (state.draggingNode) {
      const node = state.nodes.find((n) => n.id === state.draggingNode.id); if (!node || node.support) return;
      if (!state.draggingNode.moved) { saveHistory(); state.draggingNode.moved = true; }
      node.x = Math.max(28, Math.min(872, point.x)); node.y = Math.max(28, Math.min(390, point.y)); render();
    }
  });
  svg.addEventListener("pointerup", (event) => {
    if (state.drawing) finishBeam(pointFromEvent(event));
    if (state.draggingNode) { state.draggingNode = null; render(); }
  });
  svg.addEventListener("pointercancel", () => { state.draggingNode = null; if (state.drawing) { state.drawing = null; renderPreview(); } });
  svg.addEventListener("click", (event) => {
    if (event.target.closest("[data-node], .member-group") || state.drawing) return;
    if (state.selectedBeam) { toast("Start a beam by dragging from a joint."); return; }
  });
  function removeMember(id) {
    if (state.running) return; saveHistory(); state.members = state.members.filter((m) => m.id !== id);
    const used = new Set(state.members.flatMap((m) => [m.a, m.b]));
    state.nodes = state.nodes.filter((n) => used.has(n.id)); render(); toast("Beam removed.");
  }
  function updateInspector() {
    $("#jointCount").textContent = state.nodes.length; $("#memberCount").textContent = state.members.length;
    const touches = new Set(state.members.flatMap((m) => [m.a, m.b]));
    const left = state.nodes.some((n) => n.support === "left" && touches.has(n.id));
    const right = state.nodes.some((n) => n.support === "right" && touches.has(n.id));
    const done = [state.nodes.length >= 2, state.members.length > 0, left && right].filter(Boolean).length;
    $("#progressText").textContent = `${done} of 3`; $("#progressBar").style.width = `${done / 3 * 100}%`;
    document.querySelector('[data-check="joints"]').classList.toggle("complete", state.nodes.length >= 2);
    document.querySelector('[data-check="beams"]').classList.toggle("complete", state.members.length > 0);
    document.querySelector('[data-check="supports"]').classList.toggle("complete", left && right);
    const title = $("#analysisTitle"), icon = $("#analysisIcon");
    if (state.running) { title.textContent = "Bridge test running"; icon.textContent = "↻"; }
    else if (done === 3) { title.textContent = "Ready to explore"; icon.textContent = "✓"; }
    else if (state.members.length) { title.textContent = "Keep building"; icon.textContent = "…"; }
    else { title.textContent = "Ready to build"; icon.textContent = "○"; }
    $("#runButton").disabled = state.running || state.members.length === 0;
  }
  function selectTool(type) {
    state.selectedBeam = type; document.querySelectorAll(".beam-tool").forEach((button) => button.classList.toggle("selected", button.dataset.beam === type));
    setStatus("Drag from a joint to place the beam", true);
  }
  document.querySelectorAll(".beam-tool").forEach((button) => {
    button.addEventListener("click", () => selectTool(button.dataset.beam));
    button.addEventListener("dragstart", (event) => { event.dataTransfer.setData("application/x-bridge-beam", button.dataset.beam); event.dataTransfer.effectAllowed = "copy"; selectTool(button.dataset.beam); });
  });
  const jointTool = $("#jointTool");
  jointTool.addEventListener("click", () => { setStatus("Drag a joint onto the span", true); toast("Drag the joint tool onto the canvas to place a joint."); });
  jointTool.addEventListener("dragstart", (event) => { event.dataTransfer.setData("application/x-bridge-tool", "joint"); event.dataTransfer.effectAllowed = "copy"; });
  stage.addEventListener("dragover", (event) => { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; });
  stage.addEventListener("drop", (event) => {
    event.preventDefault(); const point = pointFromEvent(event);
    const tool = event.dataTransfer.getData("application/x-bridge-tool");
    const type = event.dataTransfer.getData("application/x-bridge-beam");
    if (tool === "joint") { addJoint(point); return; }
    if (type) {
      const node = nodeAt(point);
      if (!node) { toast("Start beams at a joint. Place a joint first.", "warning"); return; }
      selectTool(type); beginBeam(type, node, point);
    }
  });
  $("#undoButton").addEventListener("click", () => {
    if (!state.history.length) return;
    const snapshot = JSON.parse(state.history.pop()); state.nodes = snapshot.nodes; state.members = snapshot.members; state.drawing = null; render(); toast("Last change undone.");
  });
  $("#resetButton").addEventListener("click", () => {
    clearTimeout(state.testTimer); state.nodes = []; state.members = []; state.history = []; state.drawing = null; state.selectedBeam = null; state.running = false;
    $("#testResult").classList.add("hidden"); carLayer.replaceChildren(); render(); setStatus("Place your first joint"); toast("Workspace cleared.");
  });
  $("#runButton").addEventListener("click", () => {
    if (!state.members.length || state.running) return;
    const used = new Set(state.members.flatMap((m) => [m.a, m.b]));
    const left = state.nodes.find((n) => n.support === "left" && used.has(n.id));
    const right = state.nodes.find((n) => n.support === "right" && used.has(n.id));
    const result = $("#testResult"); result.classList.remove("hidden", "success", "warning");
    if (!left || !right) { result.classList.add("warning"); result.innerHTML = "<strong>Not connected yet</strong><span>Extend your beams to the pin and roller supports before running the visual test.</span>"; toast("Connect your design to both supports first.", "warning"); return; }
    state.running = true; updateInspector(); setStatus("Visual load test", true);
    result.classList.add("success"); result.innerHTML = "<strong>Bridge test complete</strong><span>Your bridge connects both supports. Try changing the shape or adding more bracing.</span>";
    const car = make("g", { class: "test-car", transform: "translate(160 320)" });
    car.append(make("rect", { x: 0, y: 8, width: 52, height: 23, rx: 7 })); car.append(make("path", { d: "M9 8 17 0h19l9 8Z" }));
    car.append(make("circle", { cx: 13, cy: 33, r: 5 })); car.append(make("circle", { cx: 40, cy: 33, r: 5 })); car.append(make("text", { x: 26, y: -7, "text-anchor": "middle" }));
    carLayer.replaceChildren(car);
    const from = 160, distance = 580, duration = 2300, started = performance.now();
    function animate(now) {
      const t = Math.min(1, (now - started) / duration); car.setAttribute("transform", `translate(${from + distance * t} 320)`);
      if (t < 1) state.testTimer = requestAnimationFrame(animate);
      else { state.running = false; updateInspector(); setStatus("Test complete", false); }
    }
    requestAnimationFrame(animate);
  });
  render();
})();
