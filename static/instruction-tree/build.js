/* Adapted from Kairos Data's annotation-pipeline and annotation-caption demos. */
function mountTreeBuild(root, stage, sample, onInterval, onPause, autoplay, captionTab) {
  const { nodes: samples, fps, rootId, captionNodeId } = sample;
  const f = x => Number(x.toFixed(2)).toString();
  const interval = n => f(n.start / fps) + "–" + f(n.end / fps) + " s";
  const nodeName = n => "node_" + n.id;
  const captionSample = samples[captionNodeId];
  const captionLabel = nodeName(captionSample) + " · " + interval(captionSample);
  if (stage === 'Caption') return mountTreeCaption(root, captionSample, captionLabel, onInterval, onPause, autoplay);
  root.innerHTML = `<div class="scene-heading">
    <h3 data-el="title">Merge adjacent intervals</h3>
    <div data-el="detail"></div>
  </div>
  <div>
    <div class="threshold-strip" data-el="threshold-strip" hidden><span data-el="threshold" hidden></span><span class="it-caption-node" data-el="caption-node" hidden></span></div>
    <svg class="tree-art" role="img" aria-label="Temporal tree for the 14.5-second pouch recording. Horizontal position represents video time."></svg>
  </div>
  <div class="transport">
    <button class="it-film-play" data-el="play" type="button">Play</button>
    <input class="form-range" data-el="seek" type="range" min="0" step="0.05" value="0" aria-label="Animation position">
    <span class="text-small text-muted tabular-nums" data-el="clock"></span>
  </div>
  <span class="it-node-flight" data-el="flight" aria-hidden="true" hidden></span>
  <div class="it-live" data-el="announce" aria-live="polite"></div>`;
  const events = new AbortController();
  const el = key => root.querySelector('[data-el="' + key + '"]');
  const svg = root.querySelector(".tree-art");
  const nodes = samples.map(n => ({ ...n }));
  const tree = nodes[rootId];
  const leaves = nodes.filter(n => !n.children.length);
  const merges = nodes.filter(n => n.children.length);
  const thresholdFloor = 25;
  const framesPerLeaf = Math.max(1, Math.round(fps * 2 / sample.sampleFps));
  const leafLimit = Math.max(2, Math.ceil(2 * fps / framesPerLeaf));
  const candidates = merges.filter(n => n.leafCount <= leafLimit)
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const maximum = candidates.reduce((best, n) => !best || n.ward > best.ward ? n : best, null);
  const cut = Math.max(thresholdFloor, maximum?.ward ?? thresholdFloor);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const frames = [];
  let duration = 0;
  function append(chapter, action, length, node) {
    if (chapter !== stage) return;
    frames.push({stage,action,start:duration,length,node});
    duration += length;
  }
  append("Shot","start",1.6);
  merges.forEach((n, i) => append("Shot","merge",i < 2 ? 1.8 : .55,n));
  append("Shot","built",1.2);
  append("Prune","candidate-intro",1.65);
  candidates.forEach(n => append("Prune","candidate",1.35,n));
  if (maximum) append("Prune","maximum",2.1,maximum);
  const thresholdScene = frames.length;
  append("Prune","threshold",2.3,maximum);
  // Each removed descendant has one closest retained ancestor that ends the traversal.
  const removedAt = new Map();
  const retained = new Set(nodes.filter(n => n.instruction).map(n => n.id));
  function discard(id, when, target) {
    removedAt.set(id,{when,target});
    nodes[id].children.forEach(child => discard(child,when,target));
  }
  function inspect(n) {
    if (!n.children.length) return;
    const stop = n.ward <= cut;
    if (n.children.some(id => retained.has(id) === stop)) {
      throw new Error("Pruning decision disagrees with the saved tree at " + nodeName(n));
    }
    const when = frames.length;
    append("Prune",stop ? "stop" : "split",stop ? 1.6 : 1.15,n);
    if (stop) n.children.forEach(id => discard(id,when,n));
    else n.children.map(id => nodes[id]).sort((a,b) => a.start - b.start).forEach(inspect);
  }
  if (stage === "Prune") inspect(tree);
  append("Prune","pruned",1.7);
  append("Prune","caption-next",3,nodes[captionSample.id]);
  duration = Number(duration.toFixed(2));
  const seek=el("seek");
  seek.max=String(duration);
  let time=0, running=false, raf=0, lastTick=0, priorScene=-1, width=0;
  const parent = new Map();
  nodes.forEach(n => {
    n.height = n.children.length ? 1+Math.max(...n.children.map(id=>nodes[id].height)) : 0;
    n.children.forEach(id=>parent.set(id,n.id));
  });
  const ns="http://www.w3.org/2000/svg";
  function make(tag,attrs={},host=svg) {
    const e=document.createElementNS(ns,tag);
    for (const [k,v] of Object.entries(attrs)) e.setAttribute(k,String(v));
    host.append(e); return e;
  }
  const grid=make("g"), links=make("g"), blocks=make("g"), axis=make("g");
  const marks=nodes.map(n=>{
    const rect=make("rect",{rx:4},blocks);
    const text=make("text",{"text-anchor":"middle","dominant-baseline":"central",class:"text-small"},blocks);
    const edge=parent.has(n.id)?make("line",{"stroke-width":1.2,stroke:"var(--muted-foreground)"},links):null;
    return {rect,text,edge,label:"#"+n.id,labelWidth:0};
  });
  const y=n=>178-n.height*Math.min(26,160/tree.height);
  const plotLeft=34;
  const x=t=>plotLeft+(width-plotLeft-8)*t/tree.end;
  function layout() {
    width=svg.getBoundingClientRect().width;
    if (width<10) return;
    svg.setAttribute("viewBox","0 0 "+width+" 238");
    for (const mark of marks) mark.text.textContent = mark.label;
    for (const mark of marks) mark.labelWidth = mark.text.getComputedTextLength();
    grid.replaceChildren(); axis.replaceChildren();
    make("rect",{x:plotLeft,y:202,width:x(tree.end)-plotLeft,height:4,rx:2,fill:"var(--muted-foreground)",opacity:.36},axis);
    const ticks=width<440?[0,4,8,tree.end/fps]:[0,2,4,6,8,10,12,tree.end/fps];
    ticks.forEach((value,i)=>{
      const px=x(value*fps);
      make("line",{x1:px,x2:px,y1:13,y2:199,stroke:"var(--muted-foreground)",opacity:.13},grid);
      const txt=make("text",{x:px,y:228,"text-anchor":i===0?"start":i===ticks.length-1?"end":"middle",class:"text-small"},axis);
      txt.textContent=f(value)+" s";
    });
    draw();
  }
  const accent="color-mix(in srgb,var(--viz-series-1) 49%,var(--background))";
  const neutral="color-mix(in srgb,var(--muted-foreground) 23%,var(--background))";
  const soft="color-mix(in srgb,var(--viz-series-1) 21%,var(--background))";
  const pos=n=>(x(n.start)+x(n.end))/2;
  const clamp=n=>Math.max(0,Math.min(1,n));
  const ease=t=>t*t*(3-2*t);
  el("threshold-strip").hidden = stage !== "Prune";
  const thresholdLabel = el("threshold");
  thresholdLabel.textContent = "Pruning threshold = " + f(cut);
  const captionMarker = el("caption-node");
  captionMarker.textContent = captionLabel;
  const flight = el("flight");
  let flightPath;
  function paintFlight(handoff, phase) {
    if (!handoff) {
      flight.hidden = true;
      captionTab.removeAttribute("data-receiving");
      flightPath = null;
      return;
    }
    const travel = ease(clamp((phase - .32) / .48));
    captionTab.toggleAttribute("data-receiving", reduce.matches || travel > .75);
    flight.hidden = reduce.matches || travel <= 0 || travel >= 1;
    if (flight.hidden) return;
    if (!flightPath) {
      const from = marks[captionSample.id].rect.getBoundingClientRect();
      const to = captionTab.getBoundingClientRect();
      const origin = root.getBoundingClientRect();
      flightPath = {
        x: from.left + from.width / 2 - origin.left, y: from.top + from.height / 2 - origin.top,
        dx: to.left + to.width / 2 - from.left - from.width / 2,
        dy: to.top + to.height / 2 - from.top - from.height / 2,
        startWidth: from.width, endWidth: Math.min(from.width, to.width * .55)
      };
    }
    const path = flightPath;
    const curve = Math.sin(Math.PI * travel);
    const cx = path.x + path.dx * travel + 18 * curve;
    const cy = path.y + path.dy * travel - 12 * curve;
    const w = path.startWidth + (path.endWidth - path.startWidth) * travel;
    flight.style.width = w + "px";
    const mark = marks[captionSample.id];
    flight.textContent = w >= mark.labelWidth + 4 ? mark.label : "";
    flight.style.transform = "translate(" + (cx - w / 2) + "px," + (cy - 9) + "px)";
    flight.style.opacity = String(clamp((1 - travel) / .11));
  }
  function paint(s,idx,phase) {
    const handoff = s.action === "caption-next";
    const dim = handoff ? (reduce.matches ? 1 : ease(clamp(phase / .22))) : 0;
    const lifted = handoff && !reduce.matches ? ease(clamp((phase - .32) / .14)) : 0;
    const tween=reduce.matches?1:ease(clamp(phase/.76));
    const built=s.stage==="Shot";
    const focus=s.node;
    for (const n of nodes) {
      const mark=marks[n.id];
      const pending=built && n.children.length && (s.action==="start" || (s.action==="merge" && n.id>focus.id));
      const forming=s.action==="merge" && n===focus;
      const removal=removedAt.get(n.id);
      let gone=0;
      if (removal && stage === "Prune" && idx >= removal.when) gone = idx === removal.when ? tween : 1;
      const showCaption = handoff && n === focus;
      const highlightWard = n === focus && (s.action === "stop" || s.action === "maximum" || s.action === "threshold");
      const childOfFocus = s.action === "merge" && focus.children.includes(n.id);
      const firstPair=s.action==="start" && merges[0].children.includes(n.id);
      let fill=neutral;
      if (childOfFocus) fill=soft;
      if (n===focus || firstPair) fill=accent;
      const opacity=(pending?.11:1-gone) * (showCaption ? 1 - .45 * lifted : 1 - .55 * dim);
      const half=Math.max(1,(x(n.end)-x(n.start))/2-1.6);
      const extent=forming?Math.max(.09,tween):1;
      const collapse=1-gone;
      let mid=pos(n), top=y(n);
      if(forming){
        const join=x(nodes[n.children[0]].end);
        mid=join+(mid-join)*tween;
        top+=(1-tween)*18;
      }
      if(removal && gone) {
        mid+=(pos(removal.target)-mid)*gone;
        top+=(y(removal.target)-top)*gone;
      }
      const halfNow=half*extent*collapse;
      const rect=mark.rect;
      rect.classList.toggle("ward-highlight",highlightWard);
      rect.classList.toggle("caption-target",showCaption);
      rect.setAttribute("x",mid-halfNow); rect.setAttribute("y",top);
      rect.setAttribute("width",2*halfNow); rect.setAttribute("height",18);
      rect.setAttribute("fill",fill); rect.setAttribute("opacity",opacity);
      const text=mark.text;
      text.classList.toggle("ward-highlight",highlightWard);
      text.classList.toggle("caption-target",showCaption);
      const distance=f(n.ward);
      const comparing = stage === "Prune" && n === focus && !handoff;
      const showDistance = comparing && halfNow*2 > distance.length*7+2;
      text.textContent = showDistance ? distance : mark.label;
      const fits = showDistance || 2 * halfNow >= mark.labelWidth + 2;
      text.setAttribute("x",mid); text.setAttribute("y",top+9);
      text.setAttribute("opacity",!pending && fits && (!forming||tween>.58)?opacity:0);
      const e=mark.edge;
      if (!e) continue;
      const p=nodes[parent.get(n.id)], buildingParent=s.action==="merge" && p===focus;
      const parentPending=built && (s.action==="start" || (s.action==="merge" && p.id>focus.id));
      const span=buildingParent?tween:1;
      e.setAttribute("x1",mid);e.setAttribute("x2",mid);
      e.setAttribute("y1",top);e.setAttribute("y2",top+(y(p)+18-top)*span);
      e.setAttribute("opacity",pending||parentPending?0:opacity*.57);
    }
    paintFlight(handoff, phase);
  }
  function describe(s){
    const n=s.node;
    if(s.action==="start") return ["Merge adjacent intervals",leaves.length+" base intervals. The first merge joins "+merges[0].children.map(id=>"node_"+id).join(" and ")+"."];
    if(s.action==="merge") return [n.children.map(id=>"node_"+id).join(" + ")+" → "+nodeName(n),"Ward distance "+f(n.ward)+" · "+interval(n)+". Join these adjacent intervals under their parent."];
    if(s.action==="built") return ["One tree across the recording",leaves.length+" base intervals and "+merges.length+" merges span "+interval(tree)+"."];
    if(s.action==="candidate-intro") return ["Find short merges","The two-second reference covers "+leafLimit+" base intervals. Check qualifying merges from left to right."];
    if(s.action==="candidate") return ["Candidate "+(candidates.indexOf(n)+1)+" of "+candidates.length+" · "+nodeName(n),interval(n)+" · "+n.leafCount+" base intervals · Ward distance "+f(n.ward)+"."];
    if(s.action==="maximum") return ["Largest candidate distance · "+nodeName(n),"The largest Ward distance among the "+candidates.length+" qualifying merges is "+f(n.ward)+"."];
    if(s.action==="threshold") return ["Select the pruning threshold",maximum ? "max("+f(maximum.ward)+", "+thresholdFloor+") = "+f(cut)+". Compare each visited merge to this threshold, starting at the root." : "No qualifying merges. Use the floor of "+thresholdFloor+"."];
    if(s.action==="split") return [nodeName(n)+" · inspect both children",f(n.ward)+" > "+f(cut)+". Keep the parent interval and examine "+n.children.map(i=>"node_"+i).join(" and ")+"."];
    if(s.action==="stop") return [nodeName(n)+" · stop here",f(n.ward)+" ≤ "+f(cut)+". Keep "+interval(n)+" as one leaf and collapse its descendants."];
    if(s.action==="pruned") return ["The full time span is preserved",nodes.length+" nodes → "+retained.size+" retained nodes, including "+(retained.size+1)/2+" leaves. Each retained interval receives language annotations."];
    if(s.action==="caption-next") return ["Next → 3 · Caption",
      "Follow the highlighted interval into Caption to see its eight language variants."];
  }
  function activeScene(t) {
    let i=frames.findIndex((s,j)=>j+1===frames.length || t<frames[j+1].start);
    return i<0?frames.length-1:i;
  }
  function draw(force=false) {
    if(!width)return;
    const idx=activeScene(time),s=frames[idx];
    if(idx!==priorScene || force){
      priorScene=idx;
      const handoff = s.action === "caption-next";
      thresholdLabel.hidden = stage !== "Prune" || idx < thresholdScene || handoff;
      captionMarker.hidden = !handoff;
      const [title,detail]=describe(s);
      el("title").textContent=title;el("detail").textContent=detail;
      const focus = s.node || (s.action === 'start' ? merges[0] : tree);
      onInterval(focus.id, running);
      if (handoff && running) el("announce").textContent = title + ". " + captionLabel;
    }
    paint(s,idx,clamp((time-s.start)/s.length));
    seek.value=String(time);
    el("clock").textContent=Math.round(time)+" / "+Math.round(duration)+" s";
    el("play").textContent=running?"Pause":time>=duration?"Replay":"Play";
  }
  function pause(){running=false;cancelAnimationFrame(raf);lastTick=0;}
  function loop(stamp){
    if(!running)return;
    if(lastTick)time=Math.min(duration,time+(stamp-lastTick)/1000);
    lastTick=stamp;
    if(time>=duration){
      pause();
      if(stage === "Prune" && !reduce.matches){
        const followFocus = root.contains(document.activeElement) || document.activeElement?.dataset.step === "1";
        captionTab.click();
        if (followFocus) captionTab.focus({preventScroll:true});
        return;
      }
      onPause();
    }
    draw();
    if(running)raf=requestAnimationFrame(loop);
  }
  function play(){pause();running=true;draw(true);raf=requestAnimationFrame(loop);}
  function announce(){el("announce").textContent=el("title").textContent+". "+el("detail").textContent;}
  el("play").addEventListener("click",()=>{
    if(running){pause();onPause();}
    else {if(time>=duration)time=0;play();}
    draw();announce();
  });
  seek.addEventListener("input",()=>{pause();time=Number(seek.value);draw(true);});
  seek.addEventListener("change",()=>{announce();});
  const observer = new ResizeObserver(() => { flightPath = null; layout(); });
  observer.observe(svg);
  observer.observe(captionTab);
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden && running){pause();draw();}
  }, { signal: events.signal });
  layout();
  if (document.fonts.status === "loading") {
    document.fonts.ready.then(() => { if (!events.signal.aborted) layout(); });
  }
  if (autoplay) play();
  return {
    pause() { pause(); draw(); },
    destroy() { pause(); observer.disconnect(); events.abort(); captionTab.removeAttribute("data-receiving"); }
  };
}

function mountTreeCaption(root, node, label, onInterval, onPause, autoplay) {
  root.innerHTML = `<p data-el="range"><span class="it-caption-node" data-el="interval"></span><span data-el="transition"></span></p>
  <table aria-label="Caption and instruction variants">
    <colgroup><col></colgroup><colgroup span="2"></colgroup><colgroup span="2"></colgroup>
    <thead><tr><td></td><th scope="colgroup" colspan="2">Physical</th><th scope="colgroup" colspan="2">Activity</th></tr>
      <tr><td></td><th scope="col">Specific</th><th scope="col">Category</th><th scope="col">Specific</th><th scope="col">Category</th></tr></thead>
    <tbody><tr><th scope="row">Fine</th></tr><tr><th scope="row">Coarse</th></tr></tbody>
  </table>
  <div class="reading"><h4>Instruction</h4><p data-el="instruct" aria-live="polite">Loading the example…</p></div>
  <div class="reading"><h4>Brief caption</h4><p data-el="brief"></p></div>
  <div class="transport it-caption-controls"><button data-el="play" type="button" disabled>Play</button><input data-el="seek" type="range" min="0" value="0" step="0.05" disabled aria-label="Variant animation position"></div>`;
  const el = key => root.querySelector('[data-el="' + key + '"]');

const order=[7,6,4,0,2,3,1,5]; // Successive variants change one language dimension.
const secondsPerVariant=2.6;
const duration=order.length*secondsPerVariant;
const play=el("play");
const seek=el("seek");
const buttons=[];
const language = {instruct: node.instruction, brief_caption: node.descriptions};
let selected, time=0, frame=0, started=0;
seek.max=String(duration);
function dimensions(i) {
  return [i<4 ? "Fine" : "Coarse", i%4<2 ? "Physical" : "Activity", i%2 ? "Category" : "Specific"];
}
const axisNames=["Action detail","Semantic abstraction","Object reference"];
// Action phrases in node_14, paired as [instruction, brief caption].
// Each row applies to both object wordings in the corresponding pair of variants.
const actionPhrases=[
  {detail:[["narrow edge","opposite face"],["narrow edge","opposite face"]],
   abstraction:[["narrow edge"],["narrow edge"]]},
  {detail:[["show its other side"],["show its other side"]],
   abstraction:[["show its other side"],["show its other side"]]},
  {detail:[["Rotate"],["rotate"]], abstraction:[["Rotate"],["rotate"]]},
  {detail:[["Flip"],["flips"]], abstraction:[["Flip"],["flips"]]}
];
function phrasesFor(variant,axis) {
  if (axis===2) {
    const object=variant%2 ? "package" : "spouted pouch";
    return [[object],[object]];
  }
  const actions=actionPhrases[Math.floor(variant/2)];
  return axis===0 ? actions.detail : actions.abstraction;
}
function readout(target,sentence,phrases) {
  target.replaceChildren();
  let start=0;
  for (const phrase of phrases) {
    const at=sentence.indexOf(phrase,start);
    if (at<0) continue;
    const mark=document.createElement("mark");
    mark.textContent=phrase;
    target.append(sentence.slice(start,at),mark);
    start=at+phrase.length;
  }
  target.append(sentence.slice(start));
}
function render({compareTo,force=false}={}) {
  const step=Math.min(order.length-1,Math.floor(time/secondsPerVariant+1e-9));
  const next=order[step];
  if (next!==selected || force) {
    const current=dimensions(next);
    const previous=compareTo ?? order[step-1];
    const before=previous===undefined ? [] : dimensions(previous);
    const changes=axisNames.map((_,i)=>i).filter(i=>before[i]!==current[i]);
    const axis=changes.length===1 ? changes[0] : undefined;
    const [instruction,brief]=axis===undefined ? [[],[]] : phrasesFor(next,axis);
    el("transition").textContent=axis===undefined ? "" :
      " · "+axisNames[axis]+" · "+before[axis]+" → "+current[axis];
    readout(el("instruct"),language.instruct[next],instruction);
    readout(el("brief"),language.brief_caption[next],brief);
    buttons.forEach((b,i)=>b.setAttribute("aria-pressed",String(i===next)));
    selected=next;
  }
  seek.value=String(time);
  play.textContent=frame?"Pause":time>=duration?"Replay":"Play";
}
function pause() { cancelAnimationFrame(frame);frame=0; }
function tick(now) {
  time=Math.max(0,Math.min(duration,(now-started)/1000));
  if(time>=duration) pause(); else frame=requestAnimationFrame(tick);
  render();
}
play.addEventListener("click",()=>{
  if(frame) { pause(); onPause(); }
  else {
    if(time>=duration) time=0;
    onInterval(node.id, true);
    started=performance.now()-time*1000;
    frame=requestAnimationFrame(tick);
  }
  render();
});
seek.addEventListener("input",()=>{pause();time=Number(seek.value);onInterval(node.id,false);render({force:true});});
  const rows=root.querySelectorAll("tbody tr");
  language.instruct.forEach((_,i)=>{
    const button=document.createElement("button");
    button.type="button";button.textContent=String(i+1);
    button.setAttribute("aria-label",["Variant "+(i+1),...dimensions(i)].join(" · "));
    button.addEventListener("click",()=>{pause();onInterval(node.id,false);time=order.indexOf(i)*secondsPerVariant;render({compareTo:selected});});
    rows[Math.floor(i/4)].insertCell().append(button);
    buttons.push(button);
  });
  play.disabled=false;seek.disabled=false;
  el("interval").textContent=label;
  onInterval(node.id, false);
  render();
  if (autoplay) play.click();
  return { pause() { pause(); render(); }, destroy: pause };
}
