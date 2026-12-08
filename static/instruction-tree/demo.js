(() => {
  const demo = document.querySelector('.it-demo');
  const sample = window.KAIROS_TREE_SAMPLE;
  if (!demo || !sample) return;
  const { nodes, fps } = sample;
  const $ = selector => demo.querySelector(selector);
  const all = selector => [...demo.querySelectorAll(selector)];
  const video = $('#it-video');
  video.muted = true;
  video.playsInline = true;
  const rows = $('#it-rows');
  const chart = $('#it-chart');
  const seek = $('#it-seek');
  const play = $('#it-play');
  const root = nodes[sample.rootId];
  const retainedCount = nodes.filter(n => n.instruction).length;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const palette = ['--accent-2', '--violet', '--c-text', '--accent', '--amber', '--c-state'];
  const exploreHint = 'Hover to preview. Click or tap to keep a node and play its interval.';
  const stages = ['Shot', 'Prune', 'Caption'];
  let buildPlayer;
  let mode = 'explore';
  let step = 0;
  let exploreId = root.id;
  let selected = nodes[exploreId];
  let preview = null;
  let saved = null;
  let hoverTimer, animation;
  let inView = false;
  let userPaused = false;
  let requestedFrame = selected.start, wantsPlayback = false;

  for (let i = 0; i < 8; i++) {
    const wording = [i < 4 ? 'Fine' : 'Coarse', i % 4 < 2 ? 'physical' : 'activity', i % 2 ? 'category' : 'specific'].join(' / ');
    $('#it-variant').add(new Option(wording, String(i)));
  }
  $('#it-variant').value = '7';
  const active = () => preview || selected;
  const seconds = frame => Number((frame / fps).toFixed(2));
  const range = n => seconds(n.start) + '–' + seconds(n.end) + ' s';
  const name = n => n.label || (n.children.length ? 'Merged interval' : 'Base interval');
  const fraction = frame => Math.max(0, Math.min(1, frame / root.end));
  function stopGuide() { buildPlayer?.pause(); }

  const picker = $('#it-picker');
  picker.addEventListener('change', () => pin(nodes[Number(picker.value)]));

  function updateLanguage() {
    const n = active();
    const show = mode === 'explore' && n.instruction;
    $('.it-options').hidden = !show;
    const kind = $('#it-kind').value;
    $('#it-variant').closest('label').hidden = kind === 'caption';
    if (show) {
      $('#it-words').textContent = kind === 'caption' ? n.caption : n[kind][Number($('#it-variant').value)];
    }
    picker.value = String(selected.id);
    $('#it-label').textContent = name(n);
    $('#it-span').textContent = range(n);
    seek.min = n.start;
    seek.max = n.end - 1;
    all('.it-node').forEach(b => {
      const id = Number(b.dataset.node);
      b.setAttribute('aria-pressed', String(id === selected.id));
      b.toggleAttribute('data-current', id === n.id);
    });
  }

  function showTime() {
    const n = active();
    const frame = Math.max(n.start, Math.min(n.end - 1, Math.round(video.currentTime * fps)));
    seek.value = frame;
    $('#it-time').textContent = (frame / fps).toFixed(1) + ' s';
    $('#it-head').style.left = fraction(frame) * 100 + '%';
    play.textContent = video.paused ? (frame >= n.end - 1 ? 'Replay' : 'Play') : 'Pause';
    play.setAttribute('aria-label', play.textContent + ' interval');
  }
  function move(frame, shouldPlay) {
    requestedFrame = frame;
    wantsPlayback = shouldPlay;
    if (!shouldPlay) video.pause();
    if (video.readyState < 1) { showTime(); return; }
    video.currentTime = frame / fps;
    if (shouldPlay) video.play().catch(() => { showTime(); });
    showTime();
  }
  function boundPlayback() {
    const n = active();
    if (!video.seeking && !video.paused && video.currentTime >= n.end / fps - 0.02) {
      if (mode === 'explore' && !userPaused && inView && !reduced.matches) {
        move(n.start, true);
        return;
      }
      move(n.end - 1, false);
    }
    showTime();
  }
  function tick() {
    boundPlayback();
    if (!video.paused) animation = requestAnimationFrame(tick);
  }
  video.addEventListener('loadedmetadata', () => move(requestedFrame, wantsPlayback));
  video.addEventListener('playing', () => { cancelAnimationFrame(animation); tick(); });
  video.addEventListener('pause', () => { cancelAnimationFrame(animation); showTime(); });
  video.addEventListener('ended', () => {
    const n = active();
    if (mode === 'explore' && wantsPlayback && inView && !userPaused && !reduced.matches) {
      move(n.start, true);
    } else {
      showTime();
    }
  });
  video.addEventListener('timeupdate', boundPlayback);
  video.addEventListener('seeked', showTime);
  play.addEventListener('click', () => {
    stopGuide(); loadClip();
    if (!video.paused) { userPaused = true; wantsPlayback = false; video.pause(); return; }
    userPaused = false;
    const n = active();
    const frame = Math.floor(video.currentTime * fps);
    move(frame >= n.start && frame < n.end - 1 ? frame : n.start, true);
  });
  seek.addEventListener('input', () => { userPaused = true; stopGuide(); move(Number(seek.value), false); });
  for (const select of all('#it-kind, #it-variant')) select.addEventListener('change', updateLanguage);

  function pin(n) {
    clearTimeout(hoverTimer); stopGuide();
    preview = saved = null;
    selected = n;
    userPaused = false;
    if (mode === 'explore') exploreId = n.id;
    updateLanguage(); move(n.start, true);
  }
  function peek(n) {
    if (n === preview || (n === selected && !video.paused)) return;
    stopGuide();
    if (!preview) saved = { frame: Math.max(selected.start, Math.min(selected.end - 1, Math.round(video.currentTime * fps))), playing: !video.paused };
    preview = n;
    updateLanguage(); move(n.start, !reduced.matches);
  }
  function leave(n) {
    clearTimeout(hoverTimer);
    if (preview !== n) return;
    preview = null;
    updateLanguage(); move(saved.frame, saved.playing);
    saved = null;
  }

  function drawNode(n, depth, childIds) {
    while (rows.children.length <= depth) {
      const row = document.createElement('div');
      row.className = 'it-row';
      rows.append(row);
    }
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'it-node';
    b.dataset.node = n.id;
    const label = name(n);
    picker.add(new Option(range(n) + ' · ' + name(n), String(n.id)));
    if (label === 'Return') {
      const fittedLabel = document.createElement('span');
      fittedLabel.className = 'it-fitted-label';
      fittedLabel.textContent = label;
      b.append(fittedLabel);
    } else {
      b.textContent = label;
    }
    b.title = name(n) + ' · ' + range(n);
    b.setAttribute('aria-label', b.title);
    b.style.left = fraction(n.start) * 100 + '%';
    b.style.width = 'calc(' + (fraction(n.end) - fraction(n.start)) * 100 + '% - 2px)';
    b.style.setProperty('--branch', 'var(' + palette[depth % palette.length] + ')');
    b.addEventListener('pointerenter', e => {
      if (e.pointerType !== 'mouse') return;
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(() => peek(n), 130);
    });
    b.addEventListener('pointerleave', () => leave(n));
    b.addEventListener('click', () => pin(n));
    rows.children[depth].append(b);
    childIds(n).forEach(id => drawNode(nodes[id], depth + 1, childIds));
  }
  function compactLabels() {
    if (!chart.clientWidth) return;
    for (const b of all('.it-node')) {
      const width = b.clientWidth;
      const fittedLabel = b.querySelector('.it-fitted-label');
      if (fittedLabel) {
        const sideways = width < 20 && b.clientHeight > width;
        const space = sideways ? b.clientHeight : width;
        const scale = Math.min(1, Math.max(0, space - 1) / fittedLabel.offsetWidth);
        fittedLabel.style.transform = `translate(-50%, -50%) rotate(${sideways ? -90 : 0}deg) scaleX(${scale})`;
        continue;
      }
      b.toggleAttribute('data-narrow', width < 72);
      b.removeAttribute('data-compact');
      b.toggleAttribute('data-compact', width < 38 && b.scrollWidth > width);
    }
  }
  function drawChart() {
    clearTimeout(hoverTimer);
    preview = saved = null;
    picker.replaceChildren();
    rows.replaceChildren();
    drawNode(root, 0, n => n.children.filter(id => nodes[id].instruction));
    compactLabels();
    const ticks = [0, 5 * fps, 10 * fps, root.end];
    const axis = $('#it-axis');
    axis.replaceChildren(...ticks.map(frame => {
      const t = document.createElement('span'); t.style.left = fraction(frame) * 100 + '%';
      t.textContent = seconds(frame) + ' s'; return t;
    }));
    $('#it-guide').textContent = matchMedia('(hover: none)').matches ? 'Tap a node or choose an interval to play it.' : exploreHint;
    updateLanguage();
  }
  function showMode(nextMode, stageIndex = 0) {
    clearTimeout(hoverTimer);
    buildPlayer?.destroy();
    buildPlayer = null;
    preview = saved = null;
    mode = nextMode;
    step = stageIndex;
    const building = mode === 'build';
    $('#it-explorer').hidden = building;
    $('#it-build').hidden = !building;
    $('.it-readout').hidden = building;
    $('.it-steps').hidden = !building;
    $('#it-chart-title').textContent = building ? 'Annotation pipeline' : 'Temporal tree';
    const chartLabel = building ? $('.it-top strong').textContent : retainedCount + ' nodes';
    $('#it-chart-scale').textContent = chartLabel + ' · ' + seconds(root.end) + ' s';
    all('[data-it-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.itMode === mode)));
    all('[data-step]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.step) === step)));
    if (building) {
      const syncInterval = (id, playing) => {
        selected = nodes[id];
        updateLanguage();
        move(selected.start, playing && inView && !reduced.matches);
      };
      const panel = $('#it-build');
      buildPlayer = mountTreeBuild(panel, stages[step], sample, syncInterval, () => video.pause(), inView && !reduced.matches, $('[data-step="2"]'));
    } else {
      userPaused = false;
      selected = nodes[exploreId]; drawChart(); move(selected.start, inView && !reduced.matches);
    }
  }
  all('[data-step]').forEach(b => b.addEventListener('click', () => showMode('build', Number(b.dataset.step))));
  all('[data-it-mode]').forEach(b => b.addEventListener('click', () => showMode(b.dataset.itMode)));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { stopGuide(); video.pause(); }
    else if (inView && mode === 'explore' && !userPaused && !reduced.matches) {
      const n = active();
      const frame = Math.floor(video.currentTime * fps);
      move(frame >= n.start && frame < n.end - 1 ? frame : n.start, true);
    }
  });
  drawChart(); move(selected.start, false);
  function loadClip() {
    if (video.getAttribute('src')) return;
    if (video.dataset.src) video.src = video.dataset.src;
  }
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    if (!inView) { clearTimeout(hoverTimer); stopGuide(); wantsPlayback = false; video.pause(); return; }
    loadClip();
    if (mode === 'explore' && !userPaused && !reduced.matches) {
      const n = active();
      const frame = Math.floor(video.currentTime * fps);
      move(frame >= n.start && frame < n.end - 1 ? frame : n.start, true);
    }
  }, { threshold: .12 }).observe(demo);
  new ResizeObserver(compactLabels).observe(chart);
  document.fonts.ready.then(compactLabels);
})();
