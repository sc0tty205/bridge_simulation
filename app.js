(() => {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.querySelector("#bridgeSvg"), stage = document.querySelector("#stage");
  const membersLayer = document.querySelector("#membersLayer"), nodesLayer = document.querySelector("#nodesLayer"), previewLayer = document.querySelector("#previewLayer"), carLayer = document.querySelector("#carLayer");
  const $ = (s) => document.querySelector(s);
  const beamNames = { horizontal: "Horizontal", vertical: "Vertical", "diagonal-up": "Diagonal up", "diagonal-down": "Diagonal down" };
  const jointNames = { pin: "Pin support", roller: "Roller support", fixed: "Fixed support", link: "Link support", free: "Free joint" };
  const state = { nodes: [], members: [], history: [], id: 1, selectedBeam: null, firstNode: null, drag: null, drawing: null, moved: false, toastTimer: 0, running: false };
  const make = (tag, attrs = {}) => { const el = document.createElementNS(NS, tag); Object.entries(attrs).forEach(([k,v]) => el.setAttribute(k,v)); return el; };
  function point(event) { const p = svg.createSVGPoint(); p.x = event.clientX; p.y = event.clientY; const m = svg.getScreenCTM(); return m ? p.matrixTransform(m.inverse()) : {x:450,y:250}; }
  function say(message, kind="") { const el=$("#toast"); el.textContent=message; el.className=`toast show ${kind}`; clearTimeout(state.toastTimer); state.toastTimer=setTimeout(()=>el.classList.remove("show"),2800); }
  function status(text, active=false) { $("#statusText").textContent=text; $("#statusDot").classList.toggle("active",active); }
  function checkpoint() { state.history.push(JSON.stringify({nodes:state.nodes,members:state.members})); if(state.history.length>40) state.history.shift(); }
  function onCanvas(p) { return p.x>=18&&p.x<=882&&p.y>=20&&p.y<=410; }
  function near(p, except=null, r=22) { return state.nodes.find(n=>n.id!==except&&Math.hypot(n.x-p.x,n.y-p.y)<r)||null; }
  function groundY(x) { return x<190 ? 315+(x/190)*11 : x>710 ? 337+((900-x)/190)*11 : null; }
  function addJoint(p,type="free") {
    if(!onCanvas(p)){say("Drop the joint inside the bridge scene.","warning");return;}
    if(near(p,null,23)){say("A joint is already at that spot.","warning");return;}
    checkpoint(); const gy=groundY(p.x); let y=p.y;
    if(type!=="free"&&gy!==null&&p.y>gy-75&&p.y<gy+35)y=gy-1;
    state.nodes.push({id:`j${state.id++}`,x:p.x,y,type}); state.selectedBeam=null; updatePalette(); render();
    say(`${jointNames[type]} placed${type==="pin"?" · Fx and Fy reaction":type==="roller"?" · Fy reaction":type==="fixed"?" · Fx, Fy and moment reaction":type==="link"?" · axial reaction":""}.`,"success"); status("Choose a beam, then click its first joint",true);
  }
  function selectBeam(type) { state.selectedBeam=type; state.firstNode=null; document.querySelectorAll(".beam-tool").forEach(b=>b.classList.toggle("selected",b.dataset.beam===type)); status(`${beamNames[type]} selected · click a starting joint`,true); }
  function updatePalette() { document.querySelectorAll(".joint-tool").forEach(b=>b.classList.remove("selected")); }
  function beamEnd(start,p,type) {
    const dx=p.x-start.x,dy=p.y-start.y; let x,y;
    if(type==="horizontal"){ x=start.x+(dx<0?-1:1)*Math.max(34,Math.abs(dx)); y=start.y; }
    else if(type==="vertical"){ x=start.x; y=start.y+(dy<0?-1:1)*Math.max(34,Math.abs(dy)); }
    else { const signX=dx<0?-1:1, signY=type==="diagonal-up"?-signX:signX; const length=Math.max(48,Math.min(260,Math.hypot(dx,dy))); const leg=length/Math.SQRT2; x=start.x+signX*leg; y=start.y+signY*leg; }
    return {x,y};
  }
  function activateNode(node) {
    if(!state.selectedBeam){status("Choose a beam from the left panel",false);return;}
    if(!state.firstNode){state.firstNode=node.id; status(`Starting at ${jointNames[node.type]} · click the beam tip location`,true); renderPreview();return;}
    if(state.firstNode===node.id){state.firstNode=null;renderPreview();status(`${beamNames[state.selectedBeam]} selected · click a starting joint`,true);return;}
    commitBeam(node);
  }
  function commitBeam(targetNode=null, targetPoint=null) {
    const start=state.nodes.find(n=>n.id===state.firstNode); if(!start||!state.selectedBeam)return;
    const raw=targetNode?{x:targetNode.x,y:targetNode.y}:targetPoint;
    const endPoint=beamEnd(start,raw,state.selectedBeam);
    if(!onCanvas(endPoint)){say("Keep beam tips inside the bridge scene.","warning");return;}
    let end=near(endPoint,start.id,26);
    if(targetNode&&Math.hypot(targetNode.x-endPoint.x,targetNode.y-endPoint.y)<38)end=targetNode;
    if(!end)end={id:`j${state.id++}`,x:endPoint.x,y:endPoint.y,type:"free"};
    if(end.id===start.id||Math.hypot(end.x-start.x,end.y-start.y)<30){say("Move the beam tip farther from its starting joint.","warning");return;}
    if(state.members.some(m=>(m.a===start.id&&m.b===end.id)||(m.a===end.id&&m.b===start.id))){say("Those joints already have a beam.","warning");state.firstNode=null;renderPreview();return;}
    checkpoint(); if(!state.nodes.some(n=>n.id===end.id))state.nodes.push(end);
    state.members.push({id:`b${state.id++}`,a:start.id,b:end.id,type:state.selectedBeam}); state.firstNode=end.id; $("#testResult").classList.add("hidden"); render();
    say("Beam placed tip to tip. Continue from the new joint or choose another beam.","success"); status("Beam connected · continue building",true);
  }
  function drawJointGlyph(group,node) {
    const x=node.x,y=node.y;
    if(node.type==="free") { group.append(make("circle",{cx:x,cy:y,r:9,class:"joint-ring free-ring"}),make("circle",{cx:x,cy:y,r:3.5,class:"joint-core"})); return; }
    if(node.type==="pin") { group.append(make("path",{d:`M${x} ${y+7} l-13 18 h26 z`,class:"joint-symbol pin-symbol"}),make("path",{d:`M${x-17} ${y+27}h34`,class:"support-base"})); }
    if(node.type==="roller") { group.append(make("path",{d:`M${x} ${y+2} l-13 17 h26 z`,class:"joint-symbol roller-symbol"}),make("circle",{cx:x-8,cy:y+23,r:3,class:"roller-wheel"}),make("circle",{cx:x,cy:y+23,r:3,class:"roller-wheel"}),make("circle",{cx:x+8,cy:y+23,r:3,class:"roller-wheel"})); }
    if(node.type==="fixed") { group.append(make("path",{d:`M${x-6} ${y-9}h12v18h-12z`,class:"joint-symbol fixed-symbol"}),make("path",{d:`M${x-15} ${y-11}l-8 7m8-1-8 7m8-1-8 7m8-1-8 7`,class:"fixed-hatch"})); }
    if(node.type==="link") { group.append(make("line",{x1:x,y1:y+7,x2:x+17,y2:y+25,class:"link-rod"}),make("circle",{cx:x+17,cy:y+25,r:5,class:"link-anchor"})); }
    group.append(make("circle",{cx:x,cy:y,r:6,class:"joint-ring"}),make("circle",{cx:x,cy:y,r:2.5,class:"joint-core"}));
  }
  function render() {
    membersLayer.replaceChildren(); nodesLayer.replaceChildren();
    state.members.forEach(member=>{const a=state.nodes.find(n=>n.id===member.a),b=state.nodes.find(n=>n.id===member.b);if(!a||!b)return;
      const g=make("g",{class:"member-group",tabindex:"0",role:"button",title:`${beamNames[member.type]} beam · click to remove`});
      g.append(make("line",{x1:a.x,y1:a.y,x2:b.x,y2:b.y,class:"beam-shadow"}),make("line",{x1:a.x,y1:a.y,x2:b.x,y2:b.y,class:"beam-core"}),make("line",{x1:a.x,y1:a.y,x2:b.x,y2:b.y,class:"beam-highlight"}));
      g.addEventListener("click",()=>removeMember(member.id));g.addEventListener("keydown",e=>{if(e.key==="Delete"||e.key==="Backspace")removeMember(member.id);});membersLayer.append(g);
    });
    state.nodes.forEach(node=>{const g=make("g",{class:`joint-group ${node.type}-node${state.firstNode===node.id?" active-joint":""}`,"data-node":node.id,tabindex:"0",role:"button","aria-label":`${jointNames[node.type]}. ${reactionText(node.type)}`});
      g.append(make("circle",{cx:node.x,cy:node.y,r:21,class:"joint-hit"}));drawJointGlyph(g,node);
      const label=make("title");label.textContent=`${jointNames[node.type]} — ${reactionText(node.type)}`;g.append(label);
      g.addEventListener("pointerdown",startNodeDrag);g.addEventListener("click",e=>{if(state.moved){state.moved=false;return;}activateNode(node);});nodesLayer.append(g);
    });
    renderPreview(); $("#emptyHint").classList.toggle("hidden",state.nodes.length>0); $("#undoButton").disabled=!state.history.length; updateInspector();
  }
  function reactionText(type) {return {pin:"resists horizontal and vertical translation: Fx, Fy",roller:"resists vertical translation: Fy",fixed:"resists horizontal and vertical translation and rotation: Fx, Fy, M",link:"resists translation along its axis: R",free:"member connection with no external support reaction"}[type];}
  function renderPreview() { previewLayer.replaceChildren(); if(!state.firstNode||!state.selectedBeam)return; const start=state.nodes.find(n=>n.id===state.firstNode);if(!start)return;
    const p=state.drawing||{x:start.x+100,y:start.y};const end=beamEnd(start,p,state.selectedBeam);previewLayer.append(make("line",{x1:start.x,y1:start.y,x2:end.x,y2:end.y,class:"beam-shadow preview-shadow"}),make("line",{x1:start.x,y1:start.y,x2:end.x,y2:end.y,class:"beam-core preview-beam"}),make("circle",{cx:end.x,cy:end.y,r:9,class:"preview-tip"})); }
  function startNodeDrag(event) {if(event.button!==0)return; state.drag={id:event.currentTarget.dataset.node,startX:event.clientX,startY:event.clientY,moved:false}; svg.setPointerCapture?.(event.pointerId);}
  svg.addEventListener("pointermove",event=>{const p=point(event);if(state.firstNode&&state.selectedBeam){state.drawing=p;renderPreview();}if(state.drag){const d=state.drag;if(Math.hypot(event.clientX-d.startX,event.clientY-d.startY)>5)d.moved=true;if(d.moved){const n=state.nodes.find(item=>item.id===d.id);if(n){if(!d.saved){checkpoint();d.saved=true;}n.x=Math.max(20,Math.min(880,p.x));n.y=Math.max(25,Math.min(420,p.y));render();}}}});
  svg.addEventListener("pointerup",()=>{if(state.drag){state.moved=state.drag.moved;state.drag=null;}});
  svg.addEventListener("pointercancel",()=>{state.drag=null;});
  svg.addEventListener("click",event=>{if(event.target.closest("[data-node],.member-group"))return;const p=point(event);if(state.firstNode&&state.selectedBeam)commitBeam(null,p);});
  function removeMember(id){checkpoint();state.members=state.members.filter(m=>m.id!==id);const used=new Set(state.members.flatMap(m=>[m.a,m.b]));state.nodes=state.nodes.filter(n=>used.has(n.id)||n.type!=="free");render();say("Beam removed.");}
  function updateInspector(){const used=new Set(state.members.flatMap(m=>[m.a,m.b]));const left=state.nodes.some(n=>n.x<205&&used.has(n.id)),right=state.nodes.some(n=>n.x>695&&used.has(n.id));$("#jointCount").textContent=state.nodes.length;$("#memberCount").textContent=state.members.length;
    const complete=[state.nodes.length>=2,state.members.length>0,left&&right].filter(Boolean).length;$("#progressText").textContent=`${complete} of 3`;$("#progressBar").style.width=`${complete/3*100}%`;
    document.querySelector('[data-check="joints"]').classList.toggle("complete",state.nodes.length>=2);document.querySelector('[data-check="beams"]').classList.toggle("complete",state.members.length>0);document.querySelector('[data-check="supports"]').classList.toggle("complete",left&&right);
    $("#analysisTitle").textContent=complete===3?"Ready to explore":state.members.length?"Keep building":"Ready to build";$("#analysisIcon").textContent=complete===3?"✓":state.members.length?"…":"○";$("#runButton").disabled=state.running||!state.members.length;
  }
  document.querySelectorAll(".joint-tool").forEach(button=>button.addEventListener("dragstart",event=>{event.dataTransfer.setData("application/x-joint",button.dataset.joint);event.dataTransfer.effectAllowed="copy";}));
  document.querySelectorAll(".beam-tool").forEach(button=>{button.addEventListener("click",()=>selectBeam(button.dataset.beam));button.addEventListener("dragstart",event=>{event.dataTransfer.setData("application/x-beam",button.dataset.beam);event.dataTransfer.effectAllowed="copy";selectBeam(button.dataset.beam);});});
  stage.addEventListener("dragover",event=>{event.preventDefault();event.dataTransfer.dropEffect="copy";});
  stage.addEventListener("drop",event=>{event.preventDefault();const p=point(event),joint=event.dataTransfer.getData("application/x-joint"),beam=event.dataTransfer.getData("application/x-beam");if(joint){addJoint(p,joint);return;}if(beam){selectBeam(beam);const start=near(p,null,26);if(start){state.firstNode=start.id;state.drawing=p;renderPreview();status(`Starting at ${jointNames[start.type]} · click the tip location`,true);}else say("Drop a beam near a joint to choose its starting point, then click its tip.","warning");}});
  $("#undoButton").addEventListener("click",()=>{if(!state.history.length)return;const s=JSON.parse(state.history.pop());state.nodes=s.nodes;state.members=s.members;state.firstNode=null;render();say("Last change undone.");});
  $("#resetButton").addEventListener("click",()=>{state.nodes=[];state.members=[];state.history=[];state.firstNode=null;state.selectedBeam=null;state.running=false;cancelAnimationFrame(state.animation);carLayer.replaceChildren();$("#testResult").classList.add("hidden");document.querySelectorAll(".beam-tool").forEach(b=>b.classList.remove("selected"));render();status("Drag a joint onto the canvas");say("Bridge cleared.");});
  $("#runButton").addEventListener("click",()=>{if(!state.members.length||state.running)return;const used=new Set(state.members.flatMap(m=>[m.a,m.b]));const left=state.nodes.some(n=>n.x<205&&used.has(n.id)),right=state.nodes.some(n=>n.x>695&&used.has(n.id));const result=$("#testResult");result.classList.remove("hidden","success","warning");if(!left||!right){result.classList.add("warning");result.innerHTML="<strong>Not across the gap yet</strong><span>Connect your bridge to joints on both riverbanks to run the visual crossing.</span>";say("Connect the bridge to both riverbanks first.","warning");return;}state.running=true;result.classList.add("success");result.innerHTML="<strong>Crossing complete</strong><span>The visual vehicle crossed your connected bridge. This is not a strength or safety calculation.</span>";const car=make("g",{class:"test-car",transform:"translate(155 275)"});car.append(make("rect",{x:0,y:8,width:52,height:23,rx:7}),make("path",{d:"M9 8 17 0h19l9 8Z"}),make("circle",{cx:13,cy:33,r:5}),make("circle",{cx:40,cy:33,r:5}),make("text",{x:26,y:-7,"text-anchor":"middle"}));carLayer.replaceChildren(car);const started=performance.now();function animate(now){const t=Math.min(1,(now-started)/2500);car.setAttribute("transform",`translate(${155+590*t} 275)`);if(t<1)state.animation=requestAnimationFrame(animate);else{state.running=false;status("Crossing complete");}}status("Vehicle crossing",true);state.animation=requestAnimationFrame(animate);});
  render();
})();
