/* Inference diagram, played as one control cycle in four phases:
   1 encode -> 2 foresee (one Video DiT pass, K/V cached) -> 3 act (K = 5 joint denoising steps) -> 4 execute.
   Particles run only on the paths of the current phase; nodes of other phases are dimmed. */
(function () {
  const svg = document.getElementById("arch-svg");
  if (!svg) return;
  const NS = "http://www.w3.org/2000/svg";
  const COLOR = { video: "var(--c-video)", text: "var(--c-text)", state: "var(--c-state)", kv: "var(--c-kv)", latent: "var(--c-latent)", real: "var(--c-real)" };
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const SPEED = 150;

  [...svg.querySelectorAll("#flows .flow")].forEach((p, i) => {
    const c = COLOR[p.dataset.c] || "var(--accent)";
    p.classList.add("a-flow");
    p.style.stroke = c;
    p.id = "flow-" + i;
    const len = p.getTotalLength();
    const dur = Math.max(0.5, len / SPEED);
    const n = Math.max(1, Math.min(4, Math.round(len / 80)));
    const g = document.createElementNS(NS, "g");
    g.setAttribute("class", "dots");
    g.dataset.p = p.dataset.p;
    for (let k = 0; k < n; k++) {
      const dot = document.createElementNS(NS, "circle");
      dot.setAttribute("r", "3.4");
      dot.style.fill = c;
      const am = document.createElementNS(NS, "animateMotion");
      am.setAttribute("dur", dur.toFixed(2) + "s");
      am.setAttribute("repeatCount", "indefinite");
      am.setAttribute("begin", (-(dur * k) / n).toFixed(2) + "s");
      const mp = document.createElementNS(NS, "mpath");
      mp.setAttribute("href", "#" + p.id);
      mp.setAttributeNS("http://www.w3.org/1999/xlink", "href", "#" + p.id);
      am.append(mp); dot.append(am); g.append(dot);
    }
    p.after(g);
  });

  const kstep = document.getElementById("kstep");
  const toks = [document.getElementById("tok-l"), document.getElementById("tok-r")];
  const kvfill = [...svg.querySelectorAll(".kvfill")];
  const steps = [...document.querySelectorAll("#arch .arch-steps li")];
  const chips = [...document.querySelectorAll("#arch .arch-bar .phase")];

  const canvas = document.getElementById("arch-canvas");
  if (canvas) canvas.addEventListener("scroll", () => canvas.classList.toggle("at-end", canvas.scrollLeft >= canvas.scrollWidth - canvas.clientWidth - 2), { passive: true });
  function lit(n, phase) {
    const p = Number(n.dataset.p);
    if (phase === 1) return p === 1;
    if (phase === 2) return p === 2;
    if (phase === 3) return p === 3 || n.id === "kvnode";
    return p === 4 || p === 3;
  }
  function show(phase, k) {
    svg.querySelectorAll(".node").forEach((n) => { const on = lit(n, phase); n.classList.toggle("dim", !on); n.classList.toggle("live", on); });
    svg.classList.toggle("ph4", phase === 4);
    svg.querySelectorAll(".dots").forEach((g) => g.classList.toggle("on", Number(g.dataset.p) === phase));
    svg.querySelectorAll(".a-flow").forEach((p) => p.classList.toggle("on", Number(p.dataset.p) === phase));
    kvfill.forEach((b) => b.classList.toggle("full", phase >= 2));
    if (canvas && canvas.scrollWidth > canvas.clientWidth + 4) { const f = { 1: 0, 2: 0.42, 3: 0.4, 4: 1 }[phase]; canvas.scrollTo({ left: f * (canvas.scrollWidth - canvas.clientWidth), behavior: reduce ? "auto" : "smooth" }); }
    steps.forEach((s) => s.classList.toggle("on", Number(s.dataset.ph) === phase));
    chips.forEach((s) => s.classList.toggle("on", Number(s.dataset.ph) === phase));
    const noise = phase < 3 ? 1 : phase === 3 ? 1 - (k - 1) / 5 : 0;
    toks.forEach((t) => t && (t.style.opacity = (0.35 + 0.65 * (1 - noise * 0.6)).toFixed(2)));
    toks.forEach((t) => t && t.classList.toggle("clean", phase === 4));
    kstep.textContent = phase === 3 ? `denoising step k = ${k} / 5` : phase === 4 ? "k = 5 / 5 · done → decode real stream" : "";
  }

  // timeline: [phase, k, ms]
  const TL = [[1, 0, 2200], [2, 0, 2400], [3, 1, 1100], [3, 2, 1100], [3, 3, 1100], [3, 4, 1100], [3, 5, 1100], [4, 0, 2600]];
  let idx = 0, timer = null, playing = !reduce;
  const btn = document.getElementById("arch-play");
  function step() {
    const [p, k, ms] = TL[idx];
    show(p, k);
    idx = (idx + 1) % TL.length;
    if (playing) timer = setTimeout(step, ms);
  }
  function setPlaying(v) {
    playing = v; btn.textContent = v ? "pause" : "play"; btn.setAttribute("aria-pressed", String(v));
    clearTimeout(timer);
    if (v) { svg.unpauseAnimations && svg.unpauseAnimations(); step(); } else svg.pauseAnimations && svg.pauseAnimations();
  }
  btn.addEventListener("click", () => setPlaying(!playing));
  // clicking a phase chip or step jumps there and pauses
  [...chips, ...steps].forEach((el) => el.addEventListener("click", () => {
    const ph = Number(el.dataset.ph); idx = TL.findIndex((x) => x[0] === ph); setPlaying(false); show(ph, ph === 3 ? 3 : 0);
  }));
  if (reduce) { show(4, 0); btn.textContent = "play"; btn.setAttribute("aria-pressed", "false"); }
  else step();

  if ("IntersectionObserver" in window) {
    new IntersectionObserver((es) => es.forEach((e) => {
      if (!playing) return;
      if (e.isIntersecting) svg.unpauseAnimations && svg.unpauseAnimations(); else svg.pauseAnimations && svg.pauseAnimations();
    }), { threshold: 0.05 }).observe(svg);
  }
})();

/* Self-evolution loop (05.1): propose -> imagine -> evaluate -> execute, with the same particle/dim conventions. */
(function () {
  const svg = document.getElementById("se-svg");
  if (!svg) return;
  const NS = "http://www.w3.org/2000/svg";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mk = (tag, a = {}) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) n.setAttribute(k, v); return n; };
  const flows = svg.querySelector("#se-flows"), films = svg.querySelector("#se-films"), scores = svg.querySelector("#se-scores");
  const SC = [0.52, 0.31, 0.44, 0.27, 0.48, 0.39, 0.22, 0.78];   // schematic scores; A7 has a stable gain over A0
  for (let k = 0; k < 8; k++) {
    const y = 54 + 30 * k;
    flows.append(mk("path", { class: "flow", "data-c": k === 0 ? "text" : "state", "data-p": "2", d: `M284 ${y} H340` }));
    films.append(mk("line", { x1: 508, x2: 520, y1: y, y2: y, stroke: "var(--line-2)" }));
    for (let f = 0; f < 3; f++) films.append(mk("rect", { x: 520 + f * 46, y: y - 9, width: 40, height: 18, rx: 2, class: "film" + (k === 7 ? " sel" : ""), fill: "var(--c-video)", opacity: (0.35 + 0.2 * f).toFixed(2) }));
    flows.append(mk("path", { class: "flow", "data-c": "video", "data-p": "3", d: `M658 ${y} H700` }));
    const w = 96 * SC[k];
    scores.append(mk("rect", { x: 862, y: y - 6, width: 98, height: 12, rx: 2, fill: "var(--line)" }));
    scores.append(mk("rect", { x: 862, y: y - 6, width: w.toFixed(1), height: 12, rx: 2, class: "score" + (k === 7 ? " sel" : k === 0 ? " def" : ""), fill: k === 7 ? "var(--accent)" : k === 0 ? "var(--accent-2)" : "var(--c-state)" }));
  }
  { const n = mk("text", { class: "a-sub", x: 520, y: 290 }); n.textContent = "t+1 … t+H · schematic"; films.append(n); }
  scores.append(mk("line", { x1: 862 + 96 * SC[0], x2: 862 + 96 * SC[0], y1: 40, y2: 280, stroke: "var(--accent-2)", "stroke-dasharray": "3 3" }));
  { const n = mk("text", { class: "a-sub", x: 862 + 96 * SC[0] + 4, y: 36 }); n.textContent = "A0 level"; scores.append(n); }
  { const n = mk("text", { class: "a-sub", x: 862, y: 296, style: "fill:var(--accent)" }); n.textContent = "A7: stable gain ✓"; scores.append(n); }
  const COLOR = { video: "var(--c-video)", text: "var(--c-text)", state: "var(--c-state)", real: "var(--c-real)" };
  [...svg.querySelectorAll("#se-flows .flow")].forEach((p, i) => {
    const c = COLOR[p.dataset.c] || "var(--accent)";
    p.classList.add("a-flow"); p.style.stroke = c; p.id = "se-flow-" + i;
    const len = p.getTotalLength(), dur = Math.max(0.5, len / 140), n = Math.max(1, Math.min(4, Math.round(len / 90)));
    const g = mk("g", { class: "dots" }); g.dataset.p = p.dataset.p;
    for (let k = 0; k < n; k++) {
      const dot = mk("circle", { r: 3 }); dot.style.fill = c;
      const am = mk("animateMotion", { dur: dur.toFixed(2) + "s", repeatCount: "indefinite", begin: (-(dur * k) / n).toFixed(2) + "s" });
      const mp = mk("mpath", { href: "#" + p.id }); mp.setAttributeNS("http://www.w3.org/1999/xlink", "href", "#" + p.id);
      am.append(mp); dot.append(am); g.append(dot);
    }
    p.after(g);
  });
  const steps = [...document.querySelectorAll("#se .arch-steps li")], chips = [...document.querySelectorAll("#se .arch-bar .phase")];
  const canvas = document.getElementById("se-canvas");
  function show(ph) {
    svg.querySelectorAll(".node").forEach((n) => { const p = Number(n.dataset.p); const on = p === ph || (n.id === "se-cands" && ph >= 2) || (n.id === "se-scores" && ph === 4) || (n.id === "se-films" && ph === 3); n.classList.toggle("dim", !on); n.classList.toggle("live", p === ph); });
    svg.classList.toggle("se-ph3", ph >= 3); svg.classList.toggle("se-ph4", ph === 4);
    svg.querySelectorAll(".dots").forEach((g) => g.classList.toggle("on", Number(g.dataset.p) === ph));
    svg.querySelectorAll(".a-flow").forEach((p) => p.classList.toggle("on", Number(p.dataset.p) === ph));
    steps.forEach((s) => s.classList.toggle("on", Number(s.dataset.ph) === ph));
    chips.forEach((s) => s.classList.toggle("on", Number(s.dataset.ph) === ph));
    if (canvas && canvas.scrollWidth > canvas.clientWidth + 4) canvas.scrollTo({ left: [0, 0.3, 0.75, 1][ph - 1] * (canvas.scrollWidth - canvas.clientWidth), behavior: reduce || ph === 1 ? "auto" : "smooth" });
  }
  let ph = 1, timer = null, playing = !reduce;
  const sbtn = document.getElementById("se-play");
  const loop = () => { show(ph); ph = (ph % 4) + 1; if (playing) timer = setTimeout(loop, ph === 1 ? 3200 : 2400); };
  const setPlay = (v) => { playing = v; clearTimeout(timer); if (sbtn) { sbtn.textContent = v ? "pause" : "play"; sbtn.setAttribute("aria-pressed", String(v)); } if (v) { svg.unpauseAnimations && svg.unpauseAnimations(); loop(); } else svg.pauseAnimations && svg.pauseAnimations(); };
  if (sbtn) sbtn.addEventListener("click", () => setPlay(!playing));
  [...chips, ...steps].forEach((el) => el.addEventListener("click", () => { setPlay(false); ph = Number(el.dataset.ph); show(ph); ph = (ph % 4) + 1; }));
  if (reduce) { show(4); if (sbtn) sbtn.textContent = "play"; } else loop();
  if (canvas) canvas.addEventListener("scroll", () => canvas.classList.toggle("at-end", canvas.scrollLeft >= canvas.scrollWidth - canvas.clientWidth - 2), { passive: true });
})();

/* Data engine (02.3): collect -> language -> motion -> corpus. */
(function () {
  const svg = document.getElementById("de-svg");
  if (!svg) return;
  const NS = "http://www.w3.org/2000/svg";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mk = (tag, a = {}) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) n.setAttribute(k, v); return n; };
  // curation scatter (schematic, matching Fig. 5: low scores dropped on first 3, high scores dropped on last 2)
  const dots = svg.querySelector("#de-dots"), rows = [324, 344, 364, 384, 404];
  rows.forEach((y, r) => {
    const dropLow = r < 3;
    for (let k = 0; k < 7; k++) {
      const removed = dropLow ? k === 0 : k === 6;
      dots.append(mk("circle", {
        cx: 132 + k * 17 + (r % 2) * 5, cy: y - 4, r: removed ? 3.5 : 3,
        fill: removed ? "none" : "var(--accent)",
        stroke: removed ? "var(--amber)" : "none", "stroke-width": removed ? 1.4 : 0
      }));
    }
  });
  // latent code grid (schematic)
  const code = svg.querySelector("#de-code");
  for (let i = 0; i < 4; i++) for (let j = 0; j < 8; j++) code.append(mk("rect", { x: 306 + j * 18, y: 360 + i * 12, width: 16, height: 10, rx: 1.5, fill: "var(--c-latent)", opacity: (0.2 + 0.7 * (((i * 7 + j * 13) % 10) / 10)).toFixed(2) }));
  const COLOR = { video: "var(--c-video)", text: "var(--c-text)", latent: "var(--c-latent)", real: "var(--c-real)" };
  [...svg.querySelectorAll("#de-flows .flow")].forEach((p, i) => {
    const c = COLOR[p.dataset.c] || "var(--accent)";
    p.classList.add("a-flow"); p.style.stroke = c; p.id = "de-flow-" + i;
    const len = p.getTotalLength(), dur = Math.max(0.4, len / 140), n = Math.max(1, Math.min(4, Math.round(len / 90)));
    const g = mk("g", { class: "dots" }); g.dataset.p = p.dataset.p;
    for (let k = 0; k < n; k++) {
      const d = mk("circle", { r: 3 }); d.style.fill = c;
      const am = mk("animateMotion", { dur: dur.toFixed(2) + "s", repeatCount: "indefinite", begin: (-(dur * k) / n).toFixed(2) + "s" });
      const mp = mk("mpath", { href: "#" + p.id }); mp.setAttributeNS("http://www.w3.org/1999/xlink", "href", "#" + p.id);
      am.append(mp); d.append(am); g.append(d);
    }
    p.after(g);
  });
  const root = document.getElementById("de"), canvas = document.getElementById("de-canvas");
  const steps = [...root.querySelectorAll(".arch-steps li")], chips = [...root.querySelectorAll(".arch-bar .phase")], btn = document.getElementById("de-play");
  function show(ph) {
    svg.querySelectorAll(".node").forEach((n) => { const p = Number(n.dataset.p); n.classList.toggle("dim", p !== ph); n.classList.toggle("live", p === ph); });
    svg.querySelectorAll(".dots").forEach((g) => g.classList.toggle("on", Number(g.dataset.p) === ph));
    svg.querySelectorAll(".a-flow").forEach((p) => p.classList.toggle("on", Number(p.dataset.p) === ph));
    steps.forEach((s) => s.classList.toggle("on", Number(s.dataset.ph) === ph));
    chips.forEach((s) => s.classList.toggle("on", Number(s.dataset.ph) === ph));
    if (canvas && canvas.scrollWidth > canvas.clientWidth + 4) canvas.scrollTo({ left: [0, 0.55, 0.5, 1][ph - 1] * (canvas.scrollWidth - canvas.clientWidth), behavior: reduce || ph === 1 ? "auto" : "smooth" });
  }
  let ph = 1, timer = null, playing = !reduce;
  const loop = () => { show(ph); ph = (ph % 4) + 1; if (playing) timer = setTimeout(loop, 2600); };
  const setPlay = (v) => { playing = v; clearTimeout(timer); btn.textContent = v ? "pause" : "play"; btn.setAttribute("aria-pressed", String(v)); if (v) { svg.unpauseAnimations && svg.unpauseAnimations(); loop(); } else svg.pauseAnimations && svg.pauseAnimations(); };
  btn.addEventListener("click", () => setPlay(!playing));
  [...chips, ...steps].forEach((el) => el.addEventListener("click", () => { setPlay(false); ph = Number(el.dataset.ph); show(ph); ph = (ph % 4) + 1; }));
  if (reduce) { show(4); btn.textContent = "play"; } else loop();
  if (canvas) canvas.addEventListener("scroll", () => canvas.classList.toggle("at-end", canvas.scrollLeft >= canvas.scrollWidth - canvas.clientWidth - 2), { passive: true });
})();

/* Pause the self-evolution and data-engine particle animations while off screen. */
(function () {
  if (!("IntersectionObserver" in window)) return;
  ["se-svg", "de-svg"].forEach((id) => {
    const svg = document.getElementById(id);
    if (!svg || !svg.pauseAnimations) return;
    new IntersectionObserver((es) => es.forEach((e) => (e.isIntersecting ? svg.unpauseAnimations() : svg.pauseAnimations())), { threshold: 0.05 }).observe(svg);
  });
})();
