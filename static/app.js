/* Kairos 3.2 project page: tile wall, terminal, gallery, player, tabs, bars, theme, progress. */
(function () {
  const G = window.KAIROS_GALLERY || { seen: [], ood: [], zeroshot: [], icl: [], icl_groups: [] };
  const TILES = window.KAIROS_TILES || [];
  const $ = (s, r = document) => r.querySelector(s);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const el = (tag, attrs = {}, kids = []) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") n.className = v; else if (k === "text") n.textContent = v; else if (v != null) n.setAttribute(k, v);
    }
    for (const c of [].concat(kids)) if (c) n.append(c);
    return n;
  };
  const KIND = { "new-composition": "new composition", "new-skill": "new skill" };
  G.zeroshot.forEach((t) => { if (t.id === "zeroshot-open-vocabulary-pick-and-place") t.clips = t.clips.filter((c) => !/Apple|Massage hammer|Tube package/.test(c.label)); });
  const RENAME = { "Dish stacking": "Tableware stacking", "Target-object pick-and-place": "Language-guided pick-and-place", "Tabletop wiping": "Wiping up spilled water" };
  G.seen.forEach((t) => { if (RENAME[t.title]) t.title = RENAME[t.title]; });
  G.zeroshot.forEach((t) => {
    if (RENAME[t.title]) t.title = RENAME[t.title];
    if (t.id === "zeroshot-tabletop-wiping") {
      const p = "Wipe up the spilled water on the tabletop with the blue cloth using the right hand.";
      t.prompt = p;
      t.clips.forEach((c) => { c.prompt = p; });
    }
  });
  TILES.forEach((t) => { if (RENAME[t.title]) t.title = RENAME[t.title]; });

  /* ---------- player ---------- */
  const dlg = $("#player"), pv = $("#player-video"), chips = $("#player-chips"), pp = $("#player-prompt");
  function openPlayer(title, sub, clips, start = 0, fallbackPrompt = null) {
    $("#player-title").textContent = title;
    $("#player-sub").textContent = sub || "";
    chips.replaceChildren();
    const show = (i) => {
      const c = clips[i];
      pv.poster = c.poster || ""; pv.src = c.src; pv.play().catch(() => {});
      const pr = c.prompt || fallbackPrompt;
      pp.hidden = !pr; pp.textContent = pr || "";
      [...chips.children].forEach((b, j) => b.setAttribute("aria-pressed", String(j === i)));
    };
    if (clips.length > 1) clips.forEach((c, i) => {
      const b = el("button", { class: "chip", type: "button", "aria-pressed": "false", text: c.label || `rollout ${i + 1}` });
      b.addEventListener("click", () => show(i)); chips.append(b);
    });
    chips.hidden = clips.length < 2;
    if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
    show(start);
  }
  function closePlayer() { pv.pause(); pv.removeAttribute("src"); pv.load(); if (dlg.close) dlg.close(); else dlg.removeAttribute("open"); }
  $("#player-close").addEventListener("click", closePlayer);
  dlg.addEventListener("click", (e) => { if (e.target === dlg) closePlayer(); });
  dlg.addEventListener("cancel", (e) => { e.preventDefault(); closePlayer(); });

  /* ---------- find full clip info for a tile ---------- */
  const allTasks = [...G.seen, ...G.ood, ...G.zeroshot, ...G.icl];
  function findFull(src) {
    for (const g of G.icl_groups) { const i = g.variants.findIndex((v) => v.src === src); if (i >= 0) return { title: g.title, clips: g.variants, i, prompt: g.prompt }; }
    for (const t of allTasks) { const i = t.clips.findIndex((c) => c.src === src); if (i >= 0) return { title: t.title, clips: t.clips, i, prompt: t.prompt }; }
    return null;
  }

  /* ---------- tile wall (contiguous by category: seen → zero-shot → icl) ---------- */
  const wall = $("#wall");
  const tileVideos = [];
  const autoVids = [];
  const CAT_ORDER = { seen: 0, "zero-shot": 1, icl: 2 };
  [...TILES].sort((a, b) => (CAT_ORDER[a.cat] ?? 9) - (CAT_ORDER[b.cat] ?? 9)).forEach((t) => {
    const v = el("video", { muted: "", loop: "", playsinline: "", preload: "none", poster: t.poster, "data-src": t.src, "aria-hidden": "true" });
    v.muted = true; tileVideos.push(v);
    const b = el("button", { class: "tile", type: "button", "data-title": t.title, "aria-label": `Play ${t.title}, ${t.cat.replace("-", " ")} task` }, [v, el("span", { class: "cat cat-" + t.cat })]);
    b.addEventListener("click", () => {
      const f = findFull(t.full);
      if (f) openPlayer(f.title, t.cat.replace("-", " ") + " · Unitree G1 + O6", f.clips, f.i, f.prompt);
    });
    wall.append(b);
  });

  /* ---------- planner ⇄ executor loop (illustration of paper Fig. 1b) ---------- */
  const pe = $("#pe");
  const SEQ = [
    { w: "user", t: "user → planner", x: "stack the tableware" },
    { w: "pl", g: "subtask", x: "put the bowl on the plate" },
    { w: "ex", x: "foresee ×1 · act ×5 · action chunk", n: 3 },
    { w: "obs", x: "bowl is on the plate ✓" },
    { w: "pl", g: "subtask", x: "put the cup in the bowl" },
    { w: "ex", x: "foresee ×1 · act ×5 · action chunk", n: 3 },
    { w: "obs", x: "cup is held above the bowl" },
    { w: "pl", g: "atomic", x: "lower the cup" },
    { w: "ex", x: "foresee ×1 · act ×5 · action chunk", n: 1 },
    { w: "obs", x: "tableware stacked ✓ · task done" },
  ];
  function peRow(m) {
    if (m.w === "user") return el("div", { class: "pe-row user" }, [el("span", { class: "who", text: m.t }), el("span", { class: "msg", text: "“" + m.x + "”" })]);
    if (m.w === "pl") return el("div", { class: "pe-row pl" }, [el("span", { class: "g g-" + m.g, text: m.g }), el("span", { class: "msg", text: "“" + m.x + "”" }), el("span", { class: "arrow", text: "──▶" })]);
    if (m.w === "obs") return el("div", { class: "pe-row obs" }, [el("span", { class: "who", text: "observe" }), el("span", { class: "msg", text: m.x })]);
    const chunks = el("span", { class: "chunks" });
    for (let i = 0; i < m.n; i++) chunks.append(el("i"));
    return el("div", { class: "pe-row ex" }, [el("span", { class: "msg", text: m.x }), chunks]);
  }
  function peRender(upto) {
    pe.replaceChildren(...SEQ.slice(0, upto).map(peRow));
    const rows = pe.children;
    if (rows.length) { const last = rows[rows.length - 1]; last.classList.add("new"); pe.scrollTop = Math.max(0, last.offsetTop + last.offsetHeight - pe.clientHeight); }
  }
  if (pe) {
    if (reduce) peRender(SEQ.length);
    else {
      let i = 0;
      const step = () => {
        if (i > SEQ.length) { i = 0; peRender(0); setTimeout(step, 600); return; }
        peRender(i);
        const m = SEQ[i - 1];
        const wait = !m ? 400 : m.w === "ex" ? 1500 + 450 * m.n : m.w === "pl" ? 1300 : 1100;
        i++; setTimeout(step, i > SEQ.length ? 5200 : wait);
      };
      step();
    }
  }

  /* ---------- OmniUAS slot matrix ---------- */
  const UAS = [
    ["arm joints", "1–14", 14, [0, 0, 0, 1, 1, 1, 1]],
    ["end-effector / wrist poses", "15–32", 18, [1, 1, 0, 1, 1, 1, 1]],
    ["grippers / hand aperture", "33–34", 2, [1, 0, 0, 1, 0, 1, 0]],
    ["dexterous-hand joints", "35–82", 48, [0, 1, 0, 0, 1, 0, 1]],
    ["human-hand geometry", "83–130", 48, [1, 0, 0, 0, 0, 0, 0]],
    ["waist · head", "131–137", 7, [0, 0, 0, 0, 0, 0, 1]],
    ["chassis", "138–144", 7, [0, 0, 0, 0, 0, 1, 0]],
    ["torso", "145–150", 6, [0, 0, 0, 0, 0, 1, 0]],
    ["leg joints", "151–162", 12, [0, 0, 0, 0, 0, 0, 1]],
    ["human-body root + joints", "163–238", 76, [0, 0, 1, 0, 0, 0, 0]],
    ["reserved", "239–256", 18, [0, 0, 0, 0, 0, 0, 0]],
  ];
  const uasRows = $("#uas-rows");
  if (uasRows) {
    UAS.forEach(([name, slots, dim, use]) => {
      const cells = el("div", { class: "uas-cells" });
      use.forEach((u, ci) => cells.append(el("i", { class: u ? "on" : "off", "data-col": ci })));
      uasRows.append(el("div", { class: "uas-row" + (name === "reserved" ? " res" : "") }, [
        el("span", { class: "nm" }, [name, el("small", { text: ` ${slots} · ${dim}D` })]),
        el("span", { class: "bar" }, [el("i", { style: `width:${(dim / 76 * 100).toFixed(1)}%` })]),
        cells,
      ]));
    });
    const btns = [...document.querySelectorAll(".uas-cols button")];
    let col = 0, uasTimer = null;
    const pick = (c) => {
      col = c;
      btns.forEach((b, i) => b.classList.toggle("on", i === c));
      uasRows.querySelectorAll(".uas-cells i").forEach((x) => x.classList.toggle("hl", Number(x.dataset.col) === c));
      uasRows.querySelectorAll(".uas-row").forEach((row, ri) => row.classList.toggle("act", UAS[ri][3][c] === 1));
    };
    btns.forEach((b, i) => b.addEventListener("click", () => { clearInterval(uasTimer); pick(i); }));
    pick(0);
    if (!reduce) uasTimer = setInterval(() => pick((col + 1) % 7), 1800);
  }

  /* ---------- gallery cards ---------- */
  function card({ title, text, clips, kind, onOpen, score }) {
    const thumb = el("div", { class: "thumb" }, [el("img", { src: clips[0].poster, alt: "", loading: "lazy" }),
      score ? el("span", { class: "score", text: score }) : null,
      kind ? el("span", { class: "kind", text: kind }) : null,
      clips.length > 1 ? el("span", { class: "count", text: `${clips.length} rollouts` }) : null]);
    const b = el("button", { class: "card", type: "button", "aria-label": `Play ${title}` },
      [thumb, el("div", { class: "meta" }, [el("h4", { text: title }), text ? el("p", { text }) : null])]);
    b.addEventListener("click", onOpen);
    // always-on muted preview; played only while on screen (see the IntersectionObserver below)
    const v = el("video", { "data-src": clips[0].src.replace("static/videos/", "static/previews/"), poster: clips[0].poster, muted: "", loop: "", playsinline: "", preload: "none", "aria-hidden": "true" });
    v.muted = true; thumb.insertBefore(v, thumb.children[1] || null); autoVids.push(v);
    return b;
  }
  const gridSeen = $("#grid-seen");
  G.seen.forEach((t) => gridSeen.append(card({ title: t.title, text: t.prompt, clips: t.clips, kind: t.body === "whole" ? "whole-body" : null,
    onOpen: () => openPlayer(t.title, "seen task · Unitree G1 + O6", t.clips, 0, t.prompt) })));
  const gridOod = $("#grid-ood");
  [...new Set(G.ood.map((t) => t.base))].forEach((base) => {
    const ref = G.seen.find((t) => t.id === base);
    const s1 = G.ood.find((t) => t.base === base && String(t.setting) === "1");
    const s2 = G.ood.find((t) => t.base === base && String(t.setting) === "2");
    const title = (ref || s1).title;
    const small = (t, label, sub) => (t ? card({ title: label, clips: t.clips, onOpen: () => openPlayer(`${title} · ${label}`, sub, t.clips, 0, t.prompt) }) : el("div"));
    gridOod.append(el("div", { class: "ood-row" }, [el("h4", { text: title }),
      ref ? small(ref, "in-domain", "reference rollout") : el("div"),
      small(s1, "unseen objects", "setting 1 · objects never seen in post-training"),
      small(s2, "+ lighting shift", "setting 2 · unseen objects under lighting variations")]));
  });
  const gridZs = $("#grid-zeroshot");
  [...G.zeroshot].sort((a, b) => (a.kind || "").localeCompare(b.kind || "")).forEach((t) => {
    const p = t.prompt === "place xxx into the plate" ? "Place <object> into the plate, for objects outside the training vocabulary." : t.prompt;
    gridZs.append(card({ title: t.title, text: p, clips: t.clips, kind: KIND[t.kind] || null,
      onOpen: () => openPlayer(t.title, "zero-shot · " + (KIND[t.kind] || ""), t.clips, 0, p) }));
  });
  const groups = $("#grid-icl-groups");
  G.icl_groups.forEach((g) => {
    const row = el("div", { class: "grid" });
    g.variants.forEach((v, i) => row.append(card({ title: v.label, clips: [v],
      onOpen: () => openPlayer(`${g.title} · ${v.label}`, "same instruction, different human demonstration", g.variants, i, g.prompt) })));
    groups.append(el("div", { class: "icl-group" }, [el("header", {}, [el("h4", { text: g.title }), el("p", { text: g.prompt })]), row]));
  });
  const nClips = (a) => a.reduce((s, t) => s + t.clips.length, 0);
  $("#n-seen").textContent = nClips(G.seen);
  $("#n-ood").textContent = nClips(G.ood);
  $("#n-zeroshot").textContent = nClips(G.zeroshot);
  $("#n-icl").textContent = G.icl_groups.reduce((s, g) => s + g.variants.length, 0);
  // scored vs qualitative note on ICL cards is in the tab text

  const tabs = [...document.querySelectorAll(".tab")];
  tabs.forEach((t) => t.addEventListener("click", () => tabs.forEach((x) => {
    const on = x === t; x.setAttribute("aria-selected", String(on)); $("#panel-" + x.dataset.tab).hidden = !on;
    if (!on) $("#panel-" + x.dataset.tab).querySelectorAll("video").forEach((v) => v.pause());
  })));

  /* ---------- play videos only while visible, with concurrency-limited lazy load ---------- */
  const loadQueue = [];
  let activeLoads = 0;
  const MAX_LOADS = 4;
  function drainQueue() {
    while (activeLoads < MAX_LOADS && loadQueue.length) {
      const v = loadQueue.shift();
      if (!v._wantPlay || v.getAttribute("src")) continue;
      activeLoads++;
      const done = () => { activeLoads = Math.max(0, activeLoads - 1); drainQueue(); };
      v.addEventListener("loadeddata", done, { once: true });
      v.addEventListener("error", done, { once: true });
      v.src = v.dataset.src;
      v.preload = "auto";
      if (!reduce && !paused) v.play().catch(() => {});
    }
  }
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    const v = e.target;
    if (e.isIntersecting) {
      v._wantPlay = true;
      if (!v.getAttribute("src") && v.dataset.src) {
        loadQueue.push(v);
        drainQueue();
      } else {
        if (v.preload === "none") v.preload = "auto";
        if (!reduce && !paused) v.play().catch(() => {});
      }
    } else {
      v._wantPlay = false;
      v.pause();
    }
  }), { threshold: 0.15 });
  [...tileVideos, ...autoVids, ...document.querySelectorAll("video[data-autoplay]")].forEach((v) => { v.muted = true; io.observe(v); });

  /* ---------- bars grow when visible ---------- */
  const bars = $("#bars");
  if (bars) new IntersectionObserver((es, o) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    bars.querySelectorAll(".bar").forEach((b) => (b.style.width = ((parseFloat(b.dataset.v) - 70) / 30 * 100).toFixed(1) + "%"));
    o.disconnect();
  }), { threshold: 0.3 }).observe(bars);

  /* ---------- native line charts ---------- */
  const NS = "http://www.w3.org/2000/svg";
  const sv = (tag, a = {}) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) n.setAttribute(k, v); return n; };
  function lineChart(host, series) {
    if (!host) return;
    const W = 520, H = 280, L = 40, R = 20, T = 16, B = 34, xs = ["50K", "100K", "150K", "200K"];
    const X = (i) => L + i * (W - L - R) / 3, Y = (v) => T + (1 - v / 100) * (H - T - B);
    const s = sv("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": host.querySelector("h4").textContent });
    [0, 25, 50, 75, 100].forEach((v) => { s.append(sv("line", { class: "gr", x1: L, x2: W - R, y1: Y(v), y2: Y(v) })); const tx = sv("text", { class: "tk", x: L - 8, y: Y(v) + 4, "text-anchor": "end" }); tx.textContent = v; s.append(tx); });
    xs.forEach((x, i) => { const tx = sv("text", { class: "tk", x: X(i), y: H - 12, "text-anchor": "middle" }); tx.textContent = x + " h"; s.append(tx); });
    series.forEach((se) => {
      const d = se.v.map((v, i) => `${i ? "L" : "M"}${X(i)} ${Y(v)}`).join(" ");
      const path = sv("path", { class: "ln" + (se.dash ? " dash" : ""), d, stroke: se.c });
      s.append(path);
      se.v.forEach((v, i) => {
        s.append(sv("circle", { class: "pt", cx: X(i), cy: Y(v), r: 4.5, fill: se.c }));
        if (se.label !== false && (i === 0 || i === 3 || se.all)) {
          const lowStart = se.below && i === 0 && v < 12;
          const tx = sv("text", {
            class: "vl",
            x: lowStart ? X(i) + 12 : X(i) + (i === 3 ? -2 : 2),
            y: lowStart ? Y(0) - 5 : Y(v) + (se.below ? 18 : -9),
            "text-anchor": i === 3 ? "end" : "start",
            fill: se.c,
          });
          tx.textContent = v.toFixed(1);
          s.append(tx);
        }
      });
    });
    host.append(s);
    const lg = el("div", { class: "lg" });
    series.forEach((se) => lg.append(el("span", {}, [el("i", { class: se.dash ? "dash" : null, style: se.dash ? `background:repeating-linear-gradient(90deg,${se.c} 0 4px,transparent 4px 7px)` : `background:${se.c}` }), se.name])));
    host.append(lg);
  }
  /* ---------- open-loop MAE chart (Fig. 14, 3 panels) ---------- */
  const maeHost = $("#chart-openloop"), maeGrid = $("#mae-grid");
  if (maeHost && maeGrid) {
    const PANELS = [
      { title: "(a) Task instructions (root)", tag: "−16% at 200K", real: [0.1939, 0.1617, 0.1442, 0.1420], l2r: [0.1457, 0.1367, 0.1252, 0.1194] },
      { title: "(b) Subtask instructions (internal)", tag: "−8% at 200K", real: [0.2024, 0.1804, 0.1728, 0.1713], l2r: [0.1678, 0.1645, 0.1641, 0.1572] },
      { title: "(c) Atomic instructions (leaf)", tag: "−9% at 200K", real: [0.1976, 0.1743, 0.1668, 0.1661], l2r: [0.1583, 0.1567, 0.1540, 0.1515] },
    ];
    const W = 360, H = 200, L = 42, R = 16, T = 16, B = 30, YMAX = 0.22, xs = ["50K", "100K", "150K", "200K"];
    const X = (i) => L + i * (W - L - R) / 3, Y = (v) => T + (1 - v / YMAX) * (H - T - B);
    PANELS.forEach((p) => {
      const box = el("div", { class: "mae-panel" }, [el("div", { class: "mae-head" }, [el("span", { text: p.title }), el("em", { text: p.tag })])]);
      const s = sv("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `${p.title} open-loop MAE` });
      [0, 0.05, 0.10, 0.15, 0.20].forEach((v) => {
        s.append(sv("line", { class: "gr", x1: L, x2: W - R, y1: Y(v), y2: Y(v) }));
        const tx = sv("text", { class: "tk", x: L - 7, y: Y(v) + 4, "text-anchor": "end" });
        tx.textContent = v === 0 ? "0" : v.toFixed(2);
        s.append(tx);
      });
      xs.forEach((x, i) => {
        const tx = sv("text", { class: "tk", x: X(i), y: H - 10, "text-anchor": "middle" });
        tx.textContent = x;
        s.append(tx);
      });
      // shaded gap band between real-only (upper) and Latent2Real (lower)
      const upper = p.real.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(" ");
      const lowerRev = [...p.l2r].reverse().map((v, ri) => `L${X(3 - ri).toFixed(1)} ${Y(v).toFixed(1)}`).join(" ");
      s.append(sv("path", { d: `${upper} ${lowerRev} Z`, fill: "var(--accent-2)", opacity: "0.13" }));
      // subtle fill under Latent2Real
      const l2rPath = p.l2r.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(" ");
      s.append(sv("path", { d: `${l2rPath} L${X(3).toFixed(1)} ${Y(0).toFixed(1)} L${X(0).toFixed(1)} ${Y(0).toFixed(1)} Z`, fill: "var(--accent)", opacity: "0.08" }));
      // lines & points
      [
        { vals: p.real, c: "var(--accent-2)", above: true },
        { vals: p.l2r, c: "var(--accent)", above: false },
      ].forEach((se) => {
        const d = se.vals.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(" ");
        s.append(sv("path", { class: "ln", d, stroke: se.c }));
        se.vals.forEach((v, i) => {
          s.append(sv("circle", { class: "pt", cx: X(i), cy: Y(v), r: 4, fill: se.c }));
          if (i === 0 || i === 3) {
            const tx = sv("text", {
              class: "vl",
              x: X(i) + (i === 3 ? -2 : 2),
              y: Y(v) + (se.above ? -9 : 16),
              "text-anchor": i === 3 ? "end" : "start",
              fill: se.c,
            });
            tx.textContent = (v + 1e-9).toFixed(3);
            s.append(tx);
          }
        });
      });
      box.append(s);
      maeGrid.append(box);
    });
    const lg = el("div", { class: "lg" }, [
      el("span", {}, [el("i", { style: "background:var(--accent)" }), "Latent2Real"]),
      el("span", {}, [el("i", { style: "background:var(--accent-2)" }), "real-only"]),
      el("span", { style: "color:var(--muted)", text: "· shaded band = excess error of real-only (latent-only has no pretraining OmniUAS head)" }),
    ]);
    maeHost.append(lg);
  }

  lineChart($("#chart-fewshot"), [
    { name: "Latent2Real", c: "var(--accent)", v: [46.4, 60.0, 68.8, 75.0], all: true },
    { name: "real-only", c: "var(--accent-2)", v: [28.8, 37.4, 45.0, 50.0], all: true },
    { name: "latent-only (0 at every scale)", c: "var(--amber)", v: [0, 0, 0, 0], label: false },
  ]);
  lineChart($("#chart-long"), [
    { name: "Latent2Real · task progress (NTP)", c: "var(--accent)", v: [51.7, 54.4, 66.1, 71.1], dash: true },
    { name: "Latent2Real · full-task success (SR)", c: "var(--accent)", v: [46.7, 48.0, 59.3, 63.3], below: true },
    { name: "real-only · task progress (NTP)", c: "var(--accent-2)", v: [10.0, 14.0, 32.0, 38.0], dash: true },
    { name: "real-only · full-task success (SR)", c: "var(--accent-2)", v: [6.7, 13.3, 26.7, 30.0], below: true },
    { name: "latent-only (0 on both at every scale)", c: "var(--amber)", v: [0, 0, 0, 0], label: false },
  ]);

  /* ---------- pause all autoplay ---------- */
  let paused = false;
  const pb = $("#wall-pause");
  if (pb) pb.addEventListener("click", () => {
    paused = !paused; pb.setAttribute("aria-pressed", String(paused)); pb.textContent = paused ? "▶ play videos" : "❚❚ pause videos";
    document.querySelectorAll("video:not(#player-video)").forEach((v) => (paused ? v.pause() : null));
    if (!paused) document.querySelectorAll(".tile video").forEach((v) => v.play().catch(() => {}));
  });

  /* ---------- scroll-spy for the nav ---------- */
  const navLinks = [...document.querySelectorAll(".site-nav a")];
  const spy = () => { let cur = null; navLinks.forEach((a) => { const s = $(a.getAttribute("href")); if (s && s.getBoundingClientRect().top < 120) cur = a; }); navLinks.forEach((a) => a.classList.toggle("on", a === cur)); };
  addEventListener("scroll", spy, { passive: true });

  /* ---------- progress, theme, bibtex ---------- */
  const bar = $("#progress");
  const onScroll = () => { const h = document.documentElement; bar.style.width = (100 * h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight)) + "%"; };
  addEventListener("scroll", onScroll, { passive: true }); onScroll();
  const root = document.documentElement;
  try { const t = localStorage.getItem("kairos-theme"); if (t) root.dataset.theme = t; } catch (e) {}
  $("#theme-btn").addEventListener("click", () => {
    const light = root.dataset.theme === "light";
    root.dataset.theme = light ? "dark" : "light";
    try { localStorage.setItem("kairos-theme", root.dataset.theme); } catch (e) {}
  });
  $("#copy-bib").addEventListener("click", async (e) => {
    try { await navigator.clipboard.writeText($("#bib").textContent); e.target.textContent = "copied"; }
    catch (err) { const r = document.createRange(); r.selectNodeContents($("#bib")); getSelection().removeAllRanges(); getSelection().addRange(r); e.target.textContent = "selected"; }
    setTimeout(() => (e.target.textContent = "copy"), 1600);
  });
})();
