(function () {
  const C = window.MermaidApp.CONSTANTS;
  const M = window.MermaidApp.Math;
  const G = window.MermaidApp.Geometry;
  const S = window.MermaidApp.Solver;
  const D = window.MermaidApp.Diagnostics;
  const X = window.MermaidApp.Export;

  const state = {
    currentId: null,
    title: C.SIMPLE_EXAMPLE.title,
    variables: {},
    nodes: [],
    edges: [],
    savedDiagrams: [],
    selected: null,
    editingNodeId: null,
    pendingConnect: null,
    pan: { x: 80, y: 40 },
    zoom: 1,
    snapToGrid: true,
    traceActive: false,
    traceHistory: [],
    solveVars: {},
    solvedNodes: {},
    solveLog: [],
    history: [],
    historyIndex: -1,
    diagAnalysis: { issues: [], nodeSeverity: {}, edgeSeverity: {}, errorCount: 0, warnCount: 0 },
    idCounter: 100
  };

  let deferredInstallPrompt = null;
  let addCascade = 0;
  let autoStepTimer = null;

  const $ = (id) => document.getElementById(id);
  const dom = {};

  function nextId(prefix) {
    state.idCounter++;
    return `${prefix}${Date.now().toString(36).slice(-4)}${state.idCounter}`;
  }
  const deepClone = (v) => JSON.parse(JSON.stringify(v));
  const isMobile = () => window.innerWidth <= 860;
  const snapVal = (v) => (state.snapToGrid ? Math.round(v / 10) * 10 : Math.round(v));

  let toastTimer = null;
  function showToast(msg) {
    dom.toast.textContent = msg;
    dom.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => dom.toast.classList.add('hidden'), 2200);
  }

  function syncTitleWidth() {
    dom.titleSizer.textContent = dom.titleInput.value || dom.titleInput.placeholder || 'Untitled';
  }

  function markUnsaved(flag = true) {
    dom.saveBadge.textContent = flag ? 'Unsaved' : 'Saved';
    dom.saveBadge.classList.toggle('unsaved', flag);
  }

  function updateHistoryButtons() {
    dom.btnUndo.disabled = state.historyIndex <= 0;
    dom.btnRedo.disabled = state.historyIndex >= state.history.length - 1;
    if (dom.menuUndo) dom.menuUndo.disabled = dom.btnUndo.disabled;
    if (dom.menuRedo) dom.menuRedo.disabled = dom.btnRedo.disabled;
  }

  function pushHistory() {
    const snap = JSON.stringify({ variables: state.variables, nodes: state.nodes, edges: state.edges });
    if (state.history[state.historyIndex] === snap) return;
    state.history = state.history.slice(0, state.historyIndex + 1);
    state.history.push(snap);
    if (state.history.length > 60) state.history.shift();
    state.historyIndex = state.history.length - 1;
    updateHistoryButtons();
    markUnsaved(true);
  }

  function undo() {
    if (state.historyIndex <= 0) return;
    state.historyIndex--;
    const snap = JSON.parse(state.history[state.historyIndex]);
    state.variables = snap.variables || {};
    state.nodes = snap.nodes;
    state.edges = snap.edges;
    state.selected = null;
    state.editingNodeId = null;
    updateHistoryButtons();
    renderAll();
    syncInspector();
    showToast('Undo');
  }

  function redo() {
    if (state.historyIndex >= state.history.length - 1) return;
    state.historyIndex++;
    const snap = JSON.parse(state.history[state.historyIndex]);
    state.variables = snap.variables || {};
    state.nodes = snap.nodes;
    state.edges = snap.edges;
    state.selected = null;
    state.editingNodeId = null;
    updateHistoryButtons();
    renderAll();
    syncInspector();
    showToast('Redo');
  }

  /* Theme */
  function applyTheme(dark) {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem(C.THEME_KEY, dark ? 'dark' : 'light');
    dom.iconMoon.classList.toggle('hidden', dark);
    dom.iconSun.classList.toggle('hidden', !dark);
    dom.btnTheme.title = dark ? 'Switch to Light Mode' : 'Switch to Dark Mode';
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', dark ? '#111111' : '#165B63');
    renderPalette();
    renderSwatches();
    renderAll();
  }

  /* World Transform & Rendering */
  function applyWorldTransform() {
    dom.worldLayer.style.transform = `translate(${state.pan.x}px, ${state.pan.y}px) scale(${state.zoom})`;
    dom.zoomLevel.textContent = `${Math.round(state.zoom * 100)}%`;
  }

  function ensureNodeVisible(node) {
    const rect = dom.canvasContainer.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const sx = node.x * state.zoom + state.pan.x;
    const sy = node.y * state.zoom + state.pan.y;
    const sw = node.w * state.zoom;
    const sh = node.h * state.zoom;
    const pad = 48;
    if (sx < pad || sy < pad || sx + sw > rect.width - pad || sy + sh > rect.height - pad) {
      state.pan.x = rect.width / 2 - (node.x + node.w / 2) * state.zoom;
      state.pan.y = rect.height / 2 - (node.y + node.h / 2) * state.zoom;
      applyWorldTransform();
    }
  }

  function renderAll() {
    refreshDiagnostics();
    renderNodes();
    renderEdges();
    if (state.traceActive) applyTraceHighlights();
    applyWorldTransform();
  }

  function renderNodes() {
    dom.nodesLayer.innerHTML = '';
    for (const node of state.nodes) {
      const el = document.createElement('div');
      const isSelected = state.selected?.kind === 'node' && state.selected.id === node.id;
      const isEditing = state.editingNodeId === node.id;
      const solved = state.traceActive ? state.solvedNodes[node.id] : null;
      el.className = `flow-node${isSelected ? ' selected' : ''}${isEditing ? ' editing' : ''}${solved ? ' trace-solved' : ''}`;
      el.dataset.nodeId = node.id;
      el.style.left = `${node.x}px`;
      el.style.top = `${node.y}px`;
      el.style.width = `${node.w}px`;
      el.style.height = `${node.h}px`;

      let padClass = 'pad-default';
      if (node.type === 'diamond') padClass = 'pad-diamond';
      else if (node.type === 'parallelogram') padClass = 'pad-para';
      else if (node.type === 'subprocess') padClass = 'pad-sub';
      else if (node.type === 'cylinder') padClass = 'pad-cyl';
      else if (node.type === 'circle') padClass = 'pad-circle';
      else if (node.type === 'formula') padClass = 'pad-formula';
      else if (node.type === 'gate_and' || node.type === 'gate_or') padClass = 'pad-gate';
      else if (node.type === 'note') padClass = 'pad-note';

      let badgeHtml = '';
      if (node.type === 'gate_and') badgeHtml = '<div class="node-tag">AND</div>';
      else if (node.type === 'gate_or') badgeHtml = '<div class="node-tag">OR</div>';
      else if (node.type === 'formula') badgeHtml = '<div class="node-tag tag-right">f(x)</div>';
      else if (node.type === 'note') badgeHtml = '<div class="node-tag">NOTE</div>';

      const diagSev = state.diagAnalysis?.nodeSeverity?.[node.id];
      const diagBadgeHtml = diagSev
        ? `<div class="node-diag-badge ${diagSev === 'error' ? 'err' : 'warn'}" title="${diagSev === 'error' ? 'Error — open Diagnostics' : 'Warning — open Diagnostics'}">${diagSev === 'error' ? '!' : '?'}</div>`
        : '';

      const resultPillHtml = solved
        ? `<div class="node-result-pill">${M.escapeHtml(solved.target)} = ${M.escapeHtml(S.formatNumber(solved.value))}${solved.unit ? ' ' + M.escapeHtml(solved.unit) : ''}</div>`
        : '';

      const sk = node.type === 'parallelogram' ? Math.min(22, node.w * 0.14) / 2 : 0;
      const vis = G.resolveNodeVisuals(node.fill);
      const isPendingFrom = state.pendingConnect && state.pendingConnect.nodeId === node.id;

      el.innerHTML = `
        <div class="node-outline">
          ${G.buildShapeSvg(node.type, node.w, node.h, vis.fill, !!node.dashed, vis.stroke)}
          ${diagBadgeHtml}
          ${badgeHtml}
          <div class="node-content ${padClass}" style="font-size:${node.fontSize || 13}px;color:${vis.text};">
            ${isEditing
              ? `<textarea class="inline-textarea">${M.escapeHtml(node.text)}</textarea>`
              : `<div style="width:100%;">${M.formatRichText(node.text, node.autoMath !== false)}</div>`}
          </div>
          ${resultPillHtml}
          <div class="resize-edge re-n" data-resize="n"></div>
          <div class="resize-edge re-s" data-resize="s"></div>
          <div class="resize-edge re-w" data-resize="w"></div>
          <div class="resize-edge re-e" data-resize="e"></div>
          <div class="node-port${isPendingFrom && state.pendingConnect.port === 'top' ? ' port-active' : ''}" data-port="top" style="left:50%;top:0%;"></div>
          <div class="node-port${isPendingFrom && state.pendingConnect.port === 'right' ? ' port-active' : ''}" data-port="right" style="left:calc(100% - ${sk}px);top:50%;"></div>
          <div class="node-port${isPendingFrom && state.pendingConnect.port === 'bottom' ? ' port-active' : ''}" data-port="bottom" style="left:50%;top:100%;"></div>
          <div class="node-port${isPendingFrom && state.pendingConnect.port === 'left' ? ' port-active' : ''}" data-port="left" style="left:${sk}px;top:50%;"></div>
          <div class="resize-handle rh-nw" data-resize="nw" title="Resize (Shift = keep ratio)"></div>
          <div class="resize-handle rh-ne" data-resize="ne" title="Resize (Shift = keep ratio)"></div>
          <div class="resize-handle rh-sw" data-resize="sw" title="Resize (Shift = keep ratio)"></div>
          <div class="resize-handle rh-se" data-resize="se" title="Resize (Shift = keep ratio)"></div>
        </div>
      `;

      el.addEventListener('pointerdown', (e) => onNodePointerDown(e, node));
      el.addEventListener('dblclick', (e) => {
        if (e.target.closest('.node-port') || e.target.closest('[data-resize]')) return;
        e.stopPropagation();
        if (!state.traceActive) startInlineEdit(node.id);
      });

      if (isEditing) {
        const ta = el.querySelector('textarea');
        setTimeout(() => { ta.focus(); ta.select(); }, 0);
        ta.addEventListener('pointerdown', (e) => e.stopPropagation());
        ta.addEventListener('input', (e) => {
          node.text = e.target.value;
          if (state.selected?.kind === 'node' && state.selected.id === node.id) dom.inspNodeText.value = node.text;
          markUnsaved(true);
        });
        ta.addEventListener('keydown', (e) => {
          if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
            e.preventDefault(); finishInlineEdit();
          }
        });
        ta.addEventListener('blur', () => finishInlineEdit());
      }

      el.querySelectorAll('.node-port').forEach((portEl) => {
        portEl.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          if (!state.traceActive) startConnecting(e, node.id, portEl.dataset.port);
        });
      });

      el.querySelectorAll('[data-resize]').forEach((hEl) => {
        hEl.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          if (!state.traceActive) startResizing(e, node, hEl.dataset.resize);
        });
      });

      dom.nodesLayer.appendChild(el);
    }
  }

  function renderEdges() {
    dom.edgesGroup.innerHTML = '';
    dom.edgeLabelsLayer.innerHTML = '';
    const theme = G.getThemeTokens();
    const nodeMap = Object.fromEntries(state.nodes.map((n) => [n.id, n]));
    const pairCounts = {}, pairSeen = {};
    state.edges.forEach((e) => { const k = [e.from, e.to].sort().join('::'); pairCounts[k] = (pairCounts[k] || 0) + 1; });

    for (const edge of state.edges) {
      const src = nodeMap[edge.from], tgt = nodeMap[edge.to];
      if (!src || !tgt) continue;
      const k = [edge.from, edge.to].sort().join('::');
      const idx = pairSeen[k] || 0; pairSeen[k] = idx + 1;
      const offset = pairCounts[k] > 1 ? (idx - (pairCounts[k] - 1) / 2) : 0;

      const { d, mid } = G.computeEdgeGeometry(edge, src, tgt, offset);
      const ev = G.resolveEdgeVisuals(edge, theme);
      const isSelected = state.selected?.kind === 'edge' && state.selected.id === edge.id;

      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('class', `edge-group${isSelected ? ' selected' : ''}`);

      const hit = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      hit.setAttribute('class', 'edge-hit');
      hit.setAttribute('d', d);

      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('class', 'edge-path');
      path.setAttribute('d', d);
      path.setAttribute('stroke', ev.color);
      if (ev.dash) path.setAttribute('stroke-dasharray', ev.dash);
      const arrow = edge.arrow || 'end';
      if (arrow === 'end' || arrow === 'both') path.setAttribute('marker-end', `url(#${ev.markerEnd})`);
      if (ev.markerStart) path.setAttribute('marker-start', `url(#${ev.markerStart})`);

      hit.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (!state.traceActive) selectItem('edge', edge.id, true); });
      hit.addEventListener('dblclick', (e) => {
        e.stopPropagation(); if (state.traceActive) return;
        selectItem('edge', edge.id, true); dom.inspEdgeLabel.focus(); dom.inspEdgeLabel.select();
      });

      g.appendChild(path);
      g.appendChild(hit);
      dom.edgesGroup.appendChild(g);

      if (edge.label && edge.label.trim()) {
        const pill = document.createElement('div');
        pill.className = `edge-label-pill${isSelected ? ' selected' : ''}`;
        pill.style.left = `${mid.x}px`;
        pill.style.top = `${mid.y}px`;
        pill.style.borderColor = ev.color;
        pill.style.color = ev.color;
        pill.innerHTML = M.formatRichText(edge.label, true);
        pill.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (!state.traceActive) selectItem('edge', edge.id, true); });
        pill.addEventListener('dblclick', (e) => {
          e.stopPropagation(); if (state.traceActive) return;
          selectItem('edge', edge.id, true); dom.inspEdgeLabel.focus(); dom.inspEdgeLabel.select();
        });
        dom.edgeLabelsLayer.appendChild(pill);
      }
    }
  }

  /* Unified Pointer Engine */
  let dragOp = null;
  const activePointers = new Map();
  let pinchState = null;
  let lastTap = { id: null, time: 0 };

  function screenToWorld(clientX, clientY) {
    const rect = dom.canvasContainer.getBoundingClientRect();
    return { x: (clientX - rect.left - state.pan.x) / state.zoom, y: (clientY - rect.top - state.pan.y) / state.zoom };
  }

  function createConnection(fromId, fromPort, toId, toPort) {
    if (!fromId || !toId || fromId === toId) return;
    const edge = {
      id: nextId('e'), from: fromId, to: toId, label: '', kind: 'flow', condition: '',
      route: 'curved', dashed: false, arrow: 'end', sourcePort: fromPort || 'auto', targetPort: toPort || 'auto'
    };
    state.edges.push(edge);
    pushHistory();
    clearPendingConnect();
    selectItem('edge', edge.id, true);
    showToast('Connected');
  }

  function clearPendingConnect() {
    state.pendingConnect = null;
    document.body.classList.remove('connecting');
    dom.connectBanner.classList.add('hidden');
  }

  function onNodePointerDown(e, node) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target.closest('.node-port') || e.target.closest('[data-resize]') || e.target.closest('textarea')) return;
    e.stopPropagation();

    if (state.traceActive) { jumpTraceTo(node.id); return; }

    if (state.pendingConnect) {
      if (state.pendingConnect.nodeId !== node.id) {
        createConnection(state.pendingConnect.nodeId, state.pendingConnect.port, node.id, 'auto');
        return;
      }
      clearPendingConnect(); renderNodes(); return;
    }

    if (e.pointerType !== 'mouse') {
      const now = Date.now();
      if (lastTap.id === node.id && now - lastTap.time < 320) { lastTap = { id: null, time: 0 }; startInlineEdit(node.id); return; }
      lastTap = { id: node.id, time: now };
    }

    if (state.editingNodeId && state.editingNodeId !== node.id) finishInlineEdit();
    selectItem('node', node.id, !isMobile());

    dragOp = { kind: 'move-node', pointerId: e.pointerId, node, startX: e.clientX, startY: e.clientY, origX: node.x, origY: node.y, moved: false };
  }

  function startResizing(e, node, dir) {
    dragOp = { kind: 'resize-node', dir: dir || 'se', pointerId: e.pointerId, node, startX: e.clientX, startY: e.clientY, origX: node.x, origY: node.y, origW: node.w, origH: node.h, moved: false };
  }

  function startConnecting(e, fromNodeId, fromPort) {
    if (state.pendingConnect && state.pendingConnect.nodeId !== fromNodeId) {
      createConnection(state.pendingConnect.nodeId, state.pendingConnect.port, fromNodeId, fromPort);
      return;
    }
    document.body.classList.add('connecting');
    const srcNode = state.nodes.find((n) => n.id === fromNodeId);
    const startPt = G.getPortCoords(srcNode, fromPort);
    dragOp = { kind: 'connect', pointerId: e.pointerId, fromNodeId, fromPort, startPt, startX: e.clientX, startY: e.clientY, dragged: false };
    dom.tempEdge.classList.remove('hidden');
    dom.tempEdge.setAttribute('d', `M ${startPt.x} ${startPt.y} L ${startPt.x} ${startPt.y}`);
  }

  function setupPointerListeners() {
    dom.canvasContainer.addEventListener('pointerdown', (e) => {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointers.size === 2) {
        dragOp = null;
        const pts = Array.from(activePointers.values());
        pinchState = { dist: Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y), midX: (pts[0].x + pts[1].x) / 2, midY: (pts[0].y + pts[1].y) / 2, zoom: state.zoom, panX: state.pan.x, panY: state.pan.y };
        return;
      }
      if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return;
      if (e.target.closest('.flow-node') || e.target.closest('.edge-label-pill')) return;
      if (state.editingNodeId) finishInlineEdit();
      if (state.pendingConnect) { clearPendingConnect(); renderNodes(); }
      if (!state.traceActive) selectItem(null, null);
      dragOp = { kind: 'pan', pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, origPanX: state.pan.x, origPanY: state.pan.y };
    });

    window.addEventListener('pointermove', (e) => {
      if (activePointers.has(e.pointerId)) activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinchState && activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const midX = (pts[0].x + pts[1].x) / 2, midY = (pts[0].y + pts[1].y) / 2;
        const rect = dom.canvasContainer.getBoundingClientRect();
        const newZoom = Math.min(2.5, Math.max(0.25, pinchState.zoom * (dist / Math.max(10, pinchState.dist))));
        state.zoom = newZoom;
        state.pan.x = (midX - rect.left) - ((pinchState.midX - rect.left - pinchState.panX) / pinchState.zoom) * newZoom;
        state.pan.y = (midY - rect.top) - ((pinchState.midY - rect.top - pinchState.panY) / pinchState.zoom) * newZoom;
        applyWorldTransform();
        return;
      }
      if (!dragOp || dragOp.pointerId !== e.pointerId) return;

      if (dragOp.kind === 'pan') {
        state.pan.x = dragOp.origPanX + (e.clientX - dragOp.startX);
        state.pan.y = dragOp.origPanY + (e.clientY - dragOp.startY);
        applyWorldTransform();
      } else if (dragOp.kind === 'move-node') {
        const dx = (e.clientX - dragOp.startX) / state.zoom, dy = (e.clientY - dragOp.startY) / state.zoom;
        if (Math.hypot(e.clientX - dragOp.startX, e.clientY - dragOp.startY) > 4) dragOp.moved = true;
        if (!dragOp.moved) return;
        dragOp.node.x = snapVal(dragOp.origX + dx);
        dragOp.node.y = snapVal(dragOp.origY + dy);
        const el = dom.nodesLayer.querySelector(`[data-node-id="${dragOp.node.id}"]`);
        if (el) { el.style.left = `${dragOp.node.x}px`; el.style.top = `${dragOp.node.y}px`; }
        renderEdges();
      } else if (dragOp.kind === 'resize-node') {
        const dx = (e.clientX - dragOp.startX) / state.zoom, dy = (e.clientY - dragOp.startY) / state.zoom;
        dragOp.moved = true;
        const dir = dragOp.dir;
        const minW = dragOp.node.type === 'circle' ? 50 : 60, minH = dragOp.node.type === 'circle' ? 50 : 40;
        let nx = dragOp.origX, ny = dragOp.origY, nw = dragOp.origW, nh = dragOp.origH;
        if (dir.includes('e')) nw = Math.max(minW, snapVal(dragOp.origW + dx));
        if (dir.includes('s')) nh = Math.max(minH, snapVal(dragOp.origH + dy));
        if (dir.includes('w')) { nw = Math.max(minW, snapVal(dragOp.origW - dx)); nx = dragOp.origX + (dragOp.origW - nw); }
        if (dir.includes('n')) { nh = Math.max(minH, snapVal(dragOp.origH - dy)); ny = dragOp.origY + (dragOp.origH - nh); }
        if (dragOp.node.type === 'circle') {
          const sz = Math.max(minW, (dir === 'n' || dir === 's') ? nh : (dir === 'w' || dir === 'e') ? nw : Math.max(nw, nh));
          if (dir.includes('w')) nx = dragOp.origX + (dragOp.origW - sz);
          if (dir.includes('n')) ny = dragOp.origY + (dragOp.origH - sz);
          nw = sz; nh = sz;
        } else if (e.shiftKey && dir.length === 2) {
          nh = Math.max(minH, snapVal(nw / (dragOp.origW / dragOp.origH)));
          if (dir.includes('n')) ny = dragOp.origY + (dragOp.origH - nh);
        }
        dragOp.node.x = nx; dragOp.node.y = ny; dragOp.node.w = nw; dragOp.node.h = nh;
        if (state.selected?.kind === 'node' && state.selected.id === dragOp.node.id) {
          dom.inspNodeW.value = nw; dom.inspNodeH.value = nh;
        }
        renderNodes(); renderEdges();
      } else if (dragOp.kind === 'connect') {
        if (Math.hypot(e.clientX - dragOp.startX, e.clientY - dragOp.startY) > 8) dragOp.dragged = true;
        const pt = screenToWorld(e.clientX, e.clientY);
        const { x: x1, y: y1 } = dragOp.startPt;
        const v1 = G.portVector(dragOp.fromPort);
        const h = Math.min(110, Math.max(25, Math.hypot(pt.x - x1, pt.y - y1) * 0.4));
        dom.tempEdge.setAttribute('d', `M ${x1} ${y1} C ${x1 + v1.x * h} ${y1 + v1.y * h}, ${pt.x} ${pt.y}, ${pt.x} ${pt.y}`);
      }
    });

    const endPointer = (e) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) pinchState = null;
      if (!dragOp || dragOp.pointerId !== e.pointerId) return;
      if (dragOp.kind === 'move-node') { if (dragOp.moved) pushHistory(); else if (isMobile()) syncInspector(); }
      else if (dragOp.kind === 'resize-node') { if (dragOp.moved) pushHistory(); }
      else if (dragOp.kind === 'connect') {
        dom.tempEdge.classList.add('hidden');
        if (!dragOp.dragged) {
          state.pendingConnect = { nodeId: dragOp.fromNodeId, port: dragOp.fromPort };
          dom.connectBanner.classList.remove('hidden');
          renderNodes();
        } else {
          document.body.classList.remove('connecting');
          const elAtPt = document.elementFromPoint(e.clientX, e.clientY);
          const targetPortEl = elAtPt && elAtPt.closest('.node-port');
          const targetNodeEl = elAtPt && elAtPt.closest('.flow-node');
          if (targetNodeEl && targetNodeEl.dataset.nodeId !== dragOp.fromNodeId) {
            createConnection(dragOp.fromNodeId, dragOp.fromPort, targetNodeEl.dataset.nodeId, targetPortEl ? targetPortEl.dataset.port : 'auto');
          }
        }
      }
      dragOp = null;
    };
    window.addEventListener('pointerup', endPointer);
    window.addEventListener('pointercancel', endPointer);

    dom.canvasContainer.addEventListener('wheel', (e) => {
      e.preventDefault();
      const rect = dom.canvasContainer.getBoundingClientRect();
      const mx = e.clientX - rect.left, my = e.clientY - rect.top;
      const oldZ = state.zoom, newZ = Math.min(2.5, Math.max(0.25, oldZ * (e.deltaY < 0 ? 1.1 : 0.9)));
      state.pan.x = mx - ((mx - state.pan.x) / oldZ) * newZ;
      state.pan.y = my - ((my - state.pan.y) / oldZ) * newZ;
      state.zoom = newZ; applyWorldTransform();
    }, { passive: false });

    dom.canvasContainer.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
    dom.canvasContainer.addEventListener('drop', (e) => {
      e.preventDefault();
      const def = C.SHAPE_DEFS.find((s) => s.type === e.dataTransfer.getData('text/mermaid-shape'));
      if (!def) return;
      const pt = screenToWorld(e.clientX, e.clientY);
      addNode(def, snapVal(pt.x - def.defaultW / 2), snapVal(pt.y - def.defaultH / 2));
    });
  }

  /* Smart Sizing & Layered DAG Auto-Layout */
  function measureFitBox(node) {
    const probe = document.createElement('div');
    probe.style.cssText = `
      position:fixed; left:-99999px; top:0; visibility:hidden;
      font-family:var(--font-sans); font-size:${node.fontSize || 13}px;
      line-height:1.3; text-align:center; max-width:300px; white-space:pre-wrap; word-break:break-word;
    `;
    probe.innerHTML = M.formatRichText(node.text || 'Text', node.autoMath !== false);
    document.body.appendChild(probe);
    const rect = probe.getBoundingClientRect();
    probe.remove();

    let w = Math.ceil(rect.width) + 38;
    let h = Math.ceil(rect.height) + 26;
    if (node.type === 'diamond') { w = Math.ceil(w * 1.4) + 24; h = Math.ceil(h * 1.55) + 24; }
    else if (node.type === 'parallelogram') w += 36;
    else if (node.type === 'subprocess') w += 28;
    else if (node.type === 'cylinder') h += 24;
    else if (node.type === 'formula') { w += 20; h += 12; }
    else if (node.type === 'gate_and' || node.type === 'gate_or') { w += 34; h += 14; }
    else if (node.type === 'note') { w += 18; h += 14; }
    else if (node.type === 'circle') { const d = Math.max(w, h) + 14; w = d; h = d; }
    return { w: Math.max(76, snapVal(w)), h: Math.max(46, snapVal(h)) };
  }

  function fitNodeToText(node) {
    const { w, h } = measureFitBox(node);
    const cx = node.x + node.w / 2, cy = node.y + node.h / 2;
    node.w = w; node.h = h;
    node.x = snapVal(cx - w / 2); node.y = snapVal(cy - h / 2);
    pushHistory(); renderAll(); syncInspector(); showToast('Fitted to text');
  }

  function applySizePreset(node, preset) {
    const def = C.SHAPE_DEFS.find((s) => s.type === node.type) || C.SHAPE_DEFS[1];
    const mult = preset === 'compact' ? 0.78 : preset === 'large' ? 1.35 : 1;
    const cx = node.x + node.w / 2, cy = node.y + node.h / 2;
    node.w = Math.max(60, snapVal(def.defaultW * mult));
    node.h = Math.max(44, snapVal(def.defaultH * mult));
    if (node.type === 'circle') { const d = Math.max(node.w, node.h); node.w = d; node.h = d; }
    node.x = snapVal(cx - node.w / 2); node.y = snapVal(cy - node.h / 2);
    pushHistory(); renderAll(); syncInspector();
  }

  function autoLayout(silent = false) {
    if (!state.nodes.length) return;

    state.nodes.forEach((n) => {
      if (n._autoSize) {
        const sz = measureFitBox(n);
        n.w = sz.w; n.h = sz.h;
        delete n._autoSize;
      }
    });

    const incoming = new Set(state.edges.map((e) => e.to));
    const roots = state.nodes.filter((n) => !incoming.has(n.id));
    const levelMap = {};
    const queue = (roots.length ? roots : [state.nodes[0]]).map((n) => ({ id: n.id, lv: 0, path: new Set([n.id]) }));

    while (queue.length) {
      const { id, lv, path } = queue.shift();
      if (levelMap[id] !== undefined && levelMap[id] >= lv) continue;
      levelMap[id] = lv;
      state.edges.filter((e) => e.from === id).forEach((e) => {
        if (!path.has(e.to)) {
          const nextPath = new Set(path);
          nextPath.add(e.to);
          queue.push({ id: e.to, lv: lv + 1, path: nextPath });
        }
      });
    }
    state.nodes.forEach((n) => { if (levelMap[n.id] === undefined) levelMap[n.id] = 0; });

    const byLevel = {};
    state.nodes.forEach((n) => { (byLevel[levelMap[n.id]] = byLevel[levelMap[n.id]] || []).push(n); });
    const levels = Object.keys(byLevel).map(Number).sort((a, b) => a - b);

    const xCenter = {};
    let curY = 40;
    levels.forEach((lv) => {
      const row = byLevel[lv];
      if (lv > 0) {
        row.sort((a, b) => {
          const avg = (node) => {
            const ps = state.edges.filter((e) => e.to === node.id && xCenter[e.from] !== undefined);
            return ps.length ? ps.reduce((s, e) => s + xCenter[e.from], 0) / ps.length : 0;
          };
          return avg(a) - avg(b);
        });
      }
      const gapX = 64;
      const totalW = row.reduce((s, n) => s + n.w, 0) + (row.length - 1) * gapX;
      let curX = 420 - totalW / 2;
      let maxH = 0;
      row.forEach((n) => {
        n.x = snapVal(curX);
        n.y = snapVal(curY);
        xCenter[n.id] = n.x + n.w / 2;
        curX += n.w + gapX;
        maxH = Math.max(maxH, n.h);
      });
      curY += maxH + 78;
    });

    state.edges.forEach((e) => { e.sourcePort = 'auto'; e.targetPort = 'auto'; });
    if (!silent) pushHistory();
    renderAll();
    requestAnimationFrame(fitToView);
    if (!silent) showToast('Auto-arranged');
  }

  function fitToView() {
    if (!state.nodes.length) { state.pan = { x: 40, y: 40 }; state.zoom = 1; applyWorldTransform(); return; }
    const rect = dom.canvasContainer.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const minX = Math.min(...state.nodes.map((n) => n.x));
    const minY = Math.min(...state.nodes.map((n) => n.y));
    const maxX = Math.max(...state.nodes.map((n) => n.x + n.w));
    const maxY = Math.max(...state.nodes.map((n) => n.y + n.h));
    const bw = Math.max(100, maxX - minX + 96);
    const bh = Math.max(100, maxY - minY + 96);
    const z = Math.min(1.15, Math.max(0.28, Math.min(rect.width / bw, rect.height / bh)));
    state.zoom = z;
    state.pan.x = (rect.width - (maxX - minX) * z) / 2 - minX * z;
    state.pan.y = (rect.height - (maxY - minY) * z) / 2 - minY * z;
    applyWorldTransform();
  }

  /* Selection & Inspector */
  function addNode(def, x, y) {
    let logic;
    if (def.type === 'formula') logic = { target: 'y', expr: 'a / b', unit: '' };
    else if (def.type === 'gate_and') logic = { requires: ['A', 'B'] };
    else if (def.type === 'gate_or') logic = { anyOf: ['A', 'B'] };
    else if (def.type === 'parallelogram') logic = { inputs: [] };

    const node = {
      id: nextId('n'), type: def.type, x, y, w: def.defaultW, h: def.defaultH,
      text: def.defaultText, fill: def.defaultFill, dashed: false, fontSize: 13, autoMath: true, logic
    };
    state.nodes.push(node);
    pushHistory();
    selectItem('node', node.id, !isMobile());
    if (isMobile()) closeSidebar();
  }

  function startInlineEdit(nodeId) { state.editingNodeId = nodeId; selectItem('node', nodeId, !isMobile()); renderNodes(); }
  function finishInlineEdit() { if (!state.editingNodeId) return; state.editingNodeId = null; pushHistory(); renderNodes(); }
  function selectItem(kind, id, openInspectorNow = true) {
    state.selected = kind && id ? { kind, id } : null;
    renderAll();
    if (openInspectorNow || !state.selected) syncInspector();
    else dom.btnMobileEdit.classList.toggle('hidden', !state.selected);
  }

  function renderLogicInputsEditor(node) {
    const listEl = $('insp-logic-inputs-list');
    listEl.innerHTML = '';
    const inputs = node.logic?.inputs || [];
    inputs.forEach((inp, idx) => {
      const row = document.createElement('div');
      row.className = 'logic-input-row';
      row.innerHTML = `
        <input type="text" class="field" style="padding:4px 5px;font-size:11px;" value="${M.escapeHtml(inp.var)}" placeholder="Var" data-f="var" />
        <input type="text" class="field" style="padding:4px 5px;font-size:11px;" value="${M.escapeHtml(inp.label)}" placeholder="Label" data-f="label" />
        <input type="text" class="field" style="padding:4px 5px;font-size:11px;" value="${M.escapeHtml(inp.unit || '')}" placeholder="Unit" data-f="unit" />
        <button type="button" class="btn btn-sm btn-icon btn-danger" style="height:24px;width:24px;" data-del="${idx}">✕</button>`;
      row.querySelectorAll('input').forEach((el) => {
        el.addEventListener('input', () => { inp[el.dataset.f] = el.value; markUnsaved(true); refreshDiagnostics(); renderNodes(); });
        el.addEventListener('change', pushHistory);
      });
      row.querySelector('[data-del]').addEventListener('click', () => {
        inputs.splice(idx, 1); pushHistory(); renderLogicInputsEditor(node); renderAll();
      });
      listEl.appendChild(row);
    });
  }

  function updateExprStatus(expr, statusEl) {
    if (!expr || !expr.trim()) { statusEl.textContent = ''; statusEl.className = 'logic-status'; return; }
    const v = S.validateSyntax(expr);
    if (v.valid) {
      statusEl.textContent = v.vars.length ? `Valid · uses: ${v.vars.join(', ')}` : 'Valid expression';
      statusEl.className = 'logic-status ok';
    } else {
      statusEl.textContent = `Syntax error: ${v.error}`;
      statusEl.className = 'logic-status err';
    }
  }

  function syncNodeLogicInspector(node) {
    const isFormula = node.type === 'formula';
    const isInput = node.type === 'parallelogram';
    const isGate = node.type === 'gate_and' || node.type === 'gate_or';
    const hasLogicUi = isFormula || isInput || isGate;

    $('logic-section-formula').classList.toggle('hidden', !isFormula);
    $('logic-section-inputs').classList.toggle('hidden', !isInput);
    $('logic-section-gate').classList.toggle('hidden', !isGate);
    $('logic-section-generic').classList.toggle('hidden', hasLogicUi);

    const autoOpen = isFormula || isGate || (isInput && (node.logic?.inputs?.length > 0));
    $('node-logic-drawer').classList.toggle('hidden', !autoOpen);
    $('node-logic-chev').textContent = autoOpen ? '▾' : '▸';

    if (isFormula) {
      dom.inspLogicTarget.value = node.logic?.target || '';
      dom.inspLogicUnit.value = node.logic?.unit || '';
      dom.inspLogicExpr.value = node.logic?.expr || '';
      updateExprStatus(dom.inspLogicExpr.value, $('insp-logic-expr-status'));
    } else if (isInput) {
      renderLogicInputsEditor(node);
    } else if (isGate) {
      $('logic-gate-label').textContent = node.type === 'gate_and'
        ? 'Require ALL Variables (comma-separated)'
        : 'Pass if ANY Variable Known (comma-separated)';
      const list = node.type === 'gate_and' ? (node.logic?.requires || []) : (node.logic?.anyOf || []);
      dom.inspLogicRequires.value = list.join(', ');
    }
  }

  function syncInspector() {
    dom.btnMobileEdit.classList.toggle('hidden', !state.selected);
    dom.inspNode.classList.add('hidden');
    dom.inspEdge.classList.add('hidden');

    if (!state.selected) { dom.inspector.classList.add('hidden'); syncBackdrop(); return; }

    dom.inspector.classList.remove('hidden');
    if (state.selected.kind === 'node') {
      const node = state.nodes.find((n) => n.id === state.selected.id);
      if (!node) { dom.inspector.classList.add('hidden'); return; }
      dom.inspTitle.textContent = 'Shape';
      dom.inspNode.classList.remove('hidden');
      dom.inspNodeText.value = node.text;
      dom.inspAutoMath.checked = node.autoMath !== false;
      dom.inspNodeShape.value = node.type;
      dom.inspNodeW.value = Math.round(node.w);
      dom.inspNodeH.value = Math.round(node.h);
      const visFill = G.resolveNodeVisuals(node.fill).fill;
      dom.inspCustomColor.value = visFill;
      dom.inspColorHex.textContent = visFill.toUpperCase();
      syncNodeLogicInspector(node);
      renderSwatches();
    } else if (state.selected.kind === 'edge') {
      const edge = state.edges.find((e) => e.id === state.selected.id);
      if (!edge) { dom.inspector.classList.add('hidden'); return; }
      dom.inspTitle.textContent = 'Line';
      dom.inspEdge.classList.remove('hidden');
      dom.inspEdgeLabel.value = edge.label || '';
      dom.inspEdgeArrow.value = edge.arrow || 'end';
      dom.inspEdgeSPort.value = edge.sourcePort || 'auto';
      dom.inspEdgeTPort.value = edge.targetPort || 'auto';
      dom.inspEdgeCond.value = edge.condition || '';
      updateExprStatus(dom.inspEdgeCond.value, $('insp-edge-cond-status'));
      const openCond = Boolean(edge.condition);
      $('edge-logic-drawer').classList.toggle('hidden', !openCond);
      $('edge-logic-chev').textContent = openCond ? '▾' : '▸';
      document.querySelectorAll('[data-edgekind]').forEach((b) => {
        b.classList.toggle('btn-active', b.dataset.edgekind === (edge.kind || 'flow'));
      });
    }
    syncBackdrop();
  }

  function openSidebar() { dom.sidebar.classList.remove('hidden'); if (isMobile()) dom.inspector.classList.add('hidden'); syncBackdrop(); }
  function closeSidebar() { dom.sidebar.classList.add('hidden'); syncBackdrop(); }
  function syncBackdrop() {
    const open = isMobile() && (!dom.sidebar.classList.contains('hidden') || !dom.inspector.classList.contains('hidden'));
    dom.backdrop.classList.toggle('open', open);
  }

  function insertIntoField(el, snippet) {
    const start = el.selectionStart ?? el.value.length, end = el.selectionEnd ?? el.value.length;
    el.value = el.value.slice(0, start) + snippet + el.value.slice(end);
    const cursor = snippet.endsWith('()') ? start + snippet.length - 1 : start + snippet.length;
    el.focus(); el.setSelectionRange(cursor, cursor); el.dispatchEvent(new Event('input'));
  }

  function deleteSelected() {
    if (!state.selected) return;
    if (state.selected.kind === 'node') {
      const nid = state.selected.id;
      state.nodes = state.nodes.filter((n) => n.id !== nid);
      state.edges = state.edges.filter((e) => e.from !== nid && e.to !== nid);
    } else if (state.selected.kind === 'edge') {
      state.edges = state.edges.filter((e) => e.id !== state.selected.id);
    }
    state.selected = null; state.editingNodeId = null;
    pushHistory(); renderAll(); syncInspector();
  }

  function duplicateSelectedNode() {
    if (state.selected?.kind !== 'node') return;
    const orig = state.nodes.find((n) => n.id === state.selected.id);
    if (!orig) return;
    const copy = { ...deepClone(orig), id: nextId('n'), x: orig.x + 28, y: orig.y + 28 };
    state.nodes.push(copy);
    pushHistory(); selectItem('node', copy.id, !isMobile()); showToast('Duplicated');
  }

  /* =========================================================================
   * INTERACTIVE GOAL-DRIVEN SOLVER & TRACE ENGINE
   * ========================================================================= */
  function getAllDeclaredVars() {
    const map = {};
    Object.entries(state.variables || {}).forEach(([k, meta]) => {
      map[k] = { label: meta.label || k, unit: meta.unit || '' };
    });
    state.nodes.forEach((n) => {
      if (n.logic?.inputs) n.logic.inputs.forEach((i) => { map[i.var] = { label: i.label || i.var, unit: i.unit || '' }; });
      if (n.logic?.target) map[n.logic.target] = { label: map[n.logic.target]?.label || n.logic.target, unit: n.logic.unit || map[n.logic.target]?.unit || '' };
    });
    Object.keys(state.solveVars).forEach((k) => { if (!map[k]) map[k] = { label: k, unit: '' }; });
    return map;
  }

  function logStep(line) {
    if (!line) return;
    if (state.solveLog[state.solveLog.length - 1] !== line) state.solveLog.push(line);
  }

  function renderVarsStrip() {
    const varsMeta = getAllDeclaredVars();
    const keys = Object.keys(state.solveVars);
    if (!keys.length) { dom.traceVarsStrip.classList.add('hidden'); return; }

    dom.traceVarsStrip.classList.remove('hidden');
    dom.traceVarsStrip.innerHTML = '<span style="font-family:var(--font-mono);font-size:10px;color:var(--ink-muted);font-weight:700;">VARS:</span>';

    keys.forEach((k) => {
      const val = state.solveVars[k];
      const known = S.isKnownValue(val);
      const unit = varsMeta[k]?.unit || '';
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `var-chip ${known ? 'known' : 'missing'}`;
      chip.title = `${varsMeta[k]?.label || k} — Click to edit`;
      chip.textContent = known
        ? `${k} = ${typeof val === 'number' ? S.formatNumber(val) : val}${unit ? ' ' + unit : ''}`
        : `${k} = ? (missing)`;
      chip.addEventListener('click', () => {
        const next = window.prompt(`Edit "${varsMeta[k]?.label || k}" (${k}${unit ? ', ' + unit : ''}). Leave blank to mark missing:`, known ? String(val) : '');
        if (next === null) return;
        const trimmed = next.trim();
        state.solveVars[k] = !trimmed ? null : (!Number.isNaN(Number(trimmed)) ? Number(trimmed) : trimmed);
        renderTraceStep();
      });
      dom.traceVarsStrip.appendChild(chip);
    });
  }

  function pickMatchingEdge(outgoing, gatePassed) {
    const condMatches = [];
    let elseEdge = null;
    for (const e of outgoing) {
      if (!e.condition || !e.condition.trim()) continue;
      if (['else', 'default'].includes(e.condition.trim().toLowerCase())) { elseEdge = e; continue; }
      const res = S.evaluateExpression(e.condition, state.solveVars);
      if (res.ok && Boolean(res.value)) condMatches.push(e);
    }
    if (condMatches.length >= 1) return condMatches[0];
    if (elseEdge && outgoing.some((e) => e.condition && e !== elseEdge)) return elseEdge;

    if (gatePassed === true) {
      const yesE = outgoing.find((e) => e.kind === 'yes' || /^(yes|true|have|known|ok)/i.test(e.label || ''));
      if (yesE) return yesE;
    } else if (gatePassed === false) {
      const noE = outgoing.find((e) => e.kind === 'no' || e.kind === 'fallback' || /^(no|false|missing|else|alt|fallback)/i.test(e.label || ''));
      if (noE) return noE;
    }

    if (outgoing.length === 1) return outgoing[0];
    return null;
  }

  function parseUserValue(raw) {
    const t = String(raw ?? '').trim();
    if (!t) return null;
    const num = Number(t);
    return Number.isNaN(num) ? t : num;
  }

  function startTrace() {
    if (!state.nodes.length) { showToast('Add a shape first'); return; }
    const selectedNodeId = state.selected?.kind === 'node' ? state.selected.id : null;
    finishInlineEdit();
    clearPendingConnect();
    selectItem(null, null);

    state.traceActive = true;
    state.solveVars = {};
    state.solvedNodes = {};
    state.solveLog = [`=== ${state.title} ===`];
    clearTimeout(autoStepTimer);

    dom.btnTrace.classList.remove('btn-butter');
    dom.btnTrace.classList.add('btn-tracing');
    dom.iconTracePlay.classList.add('hidden');
    dom.iconTraceStop.classList.remove('hidden');
    dom.traceBtnLabel.textContent = 'Stop';
    dom.btnTrace.title = 'Stop Trace / Solver';
    dom.traceBar.classList.remove('hidden');

    const incoming = new Set(state.edges.map((e) => e.to));
    const startNode = (selectedNodeId && state.nodes.find((n) => n.id === selectedNodeId))
      || state.nodes.find((n) => !incoming.has(n.id))
      || state.nodes[0];
    state.traceHistory = [startNode.id];
    renderNodes();
    renderTraceStep();
  }

  function stopTrace() {
    if (!state.traceActive) return;
    clearTimeout(autoStepTimer);
    state.traceActive = false;
    state.traceHistory = [];
    state.solvedNodes = {};
    dom.btnTrace.classList.add('btn-butter');
    dom.btnTrace.classList.remove('btn-tracing');
    dom.iconTracePlay.classList.remove('hidden');
    dom.iconTraceStop.classList.add('hidden');
    dom.traceBtnLabel.textContent = 'Trace';
    dom.btnTrace.title = 'Step through & solve this flowchart';
    dom.traceBar.classList.add('hidden');
    renderNodes();
  }

  function jumpTraceTo(nodeId) {
    clearTimeout(autoStepTimer);
    if (!state.traceHistory.length || state.traceHistory[state.traceHistory.length - 1] !== nodeId) {
      state.traceHistory.push(nodeId);
    }
    renderTraceStep();
  }

  function advanceTrace(targetNodeId) {
    clearTimeout(autoStepTimer);
    state.traceHistory.push(targetNodeId);
    renderTraceStep();
  }

  function renderTraceStep() {
    clearTimeout(autoStepTimer);
    if (!state.traceHistory.length) return;
    const currId = state.traceHistory[state.traceHistory.length - 1];
    const node = state.nodes.find((n) => n.id === currId);
    if (!node) return;
    const outgoing = state.edges.filter((e) => e.from === currId);

    ensureNodeVisible(node);

    dom.traceCrumbs.textContent = state.traceHistory
      .map((id) => (state.nodes.find((n) => n.id === id)?.text || id).replace(/\n/g, ' ').slice(0, 20))
      .join(' → ');
    dom.traceCurrent.innerHTML = M.formatRichText(node.text, node.autoMath !== false);
    dom.traceOptions.innerHTML = '';
    dom.traceDetailBox.innerHTML = '';
    dom.traceDetailBox.classList.add('hidden');

    let recommendedEdge = null;
    let canAutoStep = false;
    let stepTitle = 'Step';

    if (node.type === 'parallelogram' && node.logic?.inputs?.length) {
      stepTitle = 'Enter Known Values (or mark Missing)';
      dom.traceDetailBox.classList.remove('hidden');
      const form = document.createElement('div');
      form.className = 'solver-form';

      const fieldRefs = [];
      node.logic.inputs.forEach((inp) => {
        const row = document.createElement('div');
        row.className = 'solver-input-row';
        const existing = state.solveVars[inp.var];
        const isKnown = S.isKnownValue(existing);
        const isExplicitMissing = existing === null;

        const lbl = document.createElement('div');
        lbl.className = 'solver-var-label';
        lbl.innerHTML = `${M.escapeHtml(inp.label || inp.var)} <code>(${M.escapeHtml(inp.var)}${inp.unit ? ', ' + M.escapeHtml(inp.unit) : ''})</code>`;
        row.appendChild(lbl);

        if (inp.choices && inp.choices.length) {
          let chosen = isKnown ? String(existing) : (isExplicitMissing ? null : undefined);
          const btnWrap = document.createElement('div');
          btnWrap.className = 'flex-wrap';
          const refreshChoices = () => {
            btnWrap.querySelectorAll('button').forEach((b) => {
              const val = b.dataset.choiceVal;
              const active = (val === '__MISSING__' && chosen === null) || (val !== '__MISSING__' && chosen === val);
              b.classList.toggle('btn-accent', active && val !== '__MISSING__');
              b.classList.toggle('btn-danger', active && val === '__MISSING__');
            });
          };
          inp.choices.forEach((ch) => {
            const cb = document.createElement('button');
            cb.type = 'button';
            cb.className = 'btn btn-sm';
            cb.dataset.choiceVal = ch;
            cb.innerHTML = M.formatRichText(ch, true);
            cb.addEventListener('click', () => { chosen = ch; refreshChoices(); });
            btnWrap.appendChild(cb);
          });
          const mb = document.createElement('button');
          mb.type = 'button';
          mb.className = 'btn btn-sm btn-soft';
          mb.dataset.choiceVal = '__MISSING__';
          mb.textContent = 'Missing';
          mb.addEventListener('click', () => { chosen = null; refreshChoices(); });
          btnWrap.appendChild(mb);
          refreshChoices();
          row.appendChild(btnWrap);
          fieldRefs.push({ inp, read: () => (chosen === undefined ? null : parseUserValue(chosen)) });
        } else {
          const inputEl = document.createElement('input');
          inputEl.type = 'text';
          inputEl.inputMode = 'decimal';
          inputEl.className = 'field solver-num-input';
          inputEl.placeholder = inp.unit ? `value (${inp.unit})` : 'value';
          inputEl.value = isKnown ? String(existing) : '';

          const missBtn = document.createElement('button');
          missBtn.type = 'button';
          missBtn.className = `btn btn-sm ${isExplicitMissing ? 'btn-danger' : 'btn-soft'}`;
          missBtn.textContent = 'Missing';
          missBtn.addEventListener('click', () => {
            inputEl.value = '';
            missBtn.classList.add('btn-danger');
            missBtn.classList.remove('btn-soft');
          });
          inputEl.addEventListener('input', () => {
            if (inputEl.value.trim()) {
              missBtn.classList.remove('btn-danger');
              missBtn.classList.add('btn-soft');
            }
          });
          inputEl.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); commitInputs(); }
          });

          row.appendChild(inputEl);
          if (inp.unit) {
            const u = document.createElement('span');
            u.style.cssText = 'font-family:var(--font-mono);font-size:11px;color:var(--ink-muted);';
            u.textContent = inp.unit;
            row.appendChild(u);
          }
          row.appendChild(missBtn);
          fieldRefs.push({ inp, read: () => parseUserValue(inputEl.value) });
        }
        form.appendChild(row);
      });

      const commitInputs = () => {
        const summary = [];
        fieldRefs.forEach(({ inp, read }) => {
          const v = read();
          state.solveVars[inp.var] = v;
          summary.push(S.isKnownValue(v) ? `${inp.var}=${v}${inp.unit ? ' ' + inp.unit : ''}` : `${inp.var}=missing`);
        });
        logStep(`Inputs: ${summary.join(', ')}`);
        renderVarsStrip();
        const nextEdge = pickMatchingEdge(outgoing, null);
        if (nextEdge) advanceTrace(nextEdge.to);
        else renderTraceStep();
      };

      const submitBtn = document.createElement('button');
      submitBtn.type = 'button';
      submitBtn.className = 'btn btn-accent btn-sm';
      submitBtn.textContent = outgoing.length ? 'Submit & Continue →' : 'Save Values';
      submitBtn.addEventListener('click', commitInputs);
      dom.traceOptions.appendChild(submitBtn);
      dom.traceDetailBox.appendChild(form);

      const firstInput = form.querySelector('input');
      if (firstInput) setTimeout(() => firstInput.focus(), 30);

    } else if (node.type === 'gate_and' || node.type === 'gate_or') {
      const isAnd = node.type === 'gate_and';
      const vars = isAnd ? (node.logic?.requires || []) : (node.logic?.anyOf || node.logic?.requires || []);
      stepTitle = isAnd ? 'AND Gate — Checking All Required Values' : 'OR Gate — Checking Any Available Value';
      const checks = vars.map((v) => ({ v, ok: S.isKnownValue(state.solveVars[v]), val: state.solveVars[v] }));
      const passed = vars.length === 0 ? null : (isAnd ? checks.every((c) => c.ok) : checks.some((c) => c.ok));

      if (vars.length) {
        dom.traceDetailBox.classList.remove('hidden');
        const wrap = document.createElement('div');
        wrap.className = 'gate-checks';
        checks.forEach((c) => {
          const pill = document.createElement('span');
          pill.className = `gate-pill ${c.ok ? 'ok' : 'fail'}`;
          pill.textContent = c.ok ? `✓ ${c.v} = ${typeof c.val === 'number' ? S.formatNumber(c.val) : c.val}` : `✕ ${c.v} missing`;
          wrap.appendChild(pill);
        });
        const verdict = document.createElement('span');
        verdict.className = `gate-pill ${passed ? 'ok' : 'fail'}`;
        verdict.style.fontWeight = '700';
        verdict.textContent = passed ? (isAnd ? '→ ALL PRESENT' : '→ MATCH FOUND') : (isAnd ? '→ MISSING VALUES' : '→ NONE KNOWN');
        wrap.appendChild(verdict);
        dom.traceDetailBox.appendChild(wrap);
        logStep(`${isAnd ? 'AND' : 'OR'} [${vars.join(', ')}]: ${passed ? 'PASS' : 'FAIL'}`);
      }

      recommendedEdge = pickMatchingEdge(outgoing, passed);
      canAutoStep = Boolean(recommendedEdge && passed !== null);

    } else if (node.type === 'formula' && node.logic?.expr) {
      stepTitle = 'Formula Calculation';
      const target = node.logic.target || 'result';
      const expr = node.logic.expr;
      const unit = node.logic.unit || state.variables[target]?.unit || '';
      const res = S.evaluateExpression(expr, state.solveVars);

      dom.traceDetailBox.classList.remove('hidden');
      const box = document.createElement('div');
      box.className = 'solver-calc-box';

      if (res.ok) {
        const subst = S.buildSubstitutionString(expr, state.solveVars);
        state.solveVars[target] = res.value;
        state.solvedNodes[node.id] = { target, value: res.value, unit, subst, expr };
        renderNodes();

        const formattedVal = typeof res.value === 'number' ? S.formatNumber(res.value) : String(res.value);
        box.innerHTML = `
          <div>Formula: ${M.formatRichText(`${target} = ${expr}`, true)}</div>
          <div style="color:var(--ink-muted);">Substitute: ${M.escapeHtml(target)} = ${M.escapeHtml(subst)}</div>
          <div class="solver-calc-result">Result: ${M.escapeHtml(target)} = ${M.escapeHtml(formattedVal)}${unit ? ' ' + M.escapeHtml(unit) : ''}</div>`;
        logStep(`Compute: ${target} = ${expr} = ${subst} = ${formattedVal}${unit ? ' ' + unit : ''}`);
        recommendedEdge = pickMatchingEdge(outgoing, true);
        canAutoStep = Boolean(recommendedEdge);
      } else {
        delete state.solvedNodes[node.id];
        box.innerHTML = `
          <div>Formula: ${M.formatRichText(`${target} = ${expr}`, true)}</div>
          <div class="solver-calc-missing">Cannot compute — ${M.escapeHtml(res.error)}</div>`;
        logStep(`Skipped ${target} = ${expr} (${res.error})`);
        if (!res.missing || !res.missing.length) {
          D.recordRuntime('error', 'Solver', `Formula "${target} = ${expr}" failed: ${res.error}`, { nodeId: node.id });
        }
        recommendedEdge = pickMatchingEdge(outgoing, false);
        canAutoStep = Boolean(recommendedEdge);
      }
      dom.traceDetailBox.appendChild(box);

    } else if (node.type === 'diamond') {
      stepTitle = 'Decision Branch';
      recommendedEdge = pickMatchingEdge(outgoing, null);
      canAutoStep = Boolean(recommendedEdge && outgoing.some((e) => e.condition));

    } else {
      stepTitle = node.type === 'note' ? 'Concept / Thought Process' : (outgoing.length ? 'Current Step' : 'Final Result');
      recommendedEdge = pickMatchingEdge(outgoing, null);
      if (node.type === 'note') logStep(`Concept: ${node.text.replace(/\n/g, ' ')}`);
    }

    dom.traceStepType.textContent = stepTitle;

    const isInputForm = node.type === 'parallelogram' && node.logic?.inputs?.length > 0;
    if (!isInputForm) {
      if (outgoing.length) {
        outgoing.forEach((edge) => {
          const target = state.nodes.find((n) => n.id === edge.to);
          const isRec = recommendedEdge && recommendedEdge.id === edge.id;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `btn btn-sm ${isRec ? 'btn-accent' : 'btn-butter'}`;
          const prefix = isRec && outgoing.length > 1 ? '★ ' : '';
          btn.innerHTML = edge.label
            ? `${prefix}${M.formatRichText(edge.label, true)}`
            : `${prefix}→ ${M.escapeHtml((target?.text || 'Next').replace(/\n/g, ' ').slice(0, 22))}`;
          btn.addEventListener('click', () => advanceTrace(edge.to));
          dom.traceOptions.appendChild(btn);
        });
      } else {
        const solvedHere = state.solvedNodes[node.id];
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'btn btn-accent btn-sm btn-mono';
        copyBtn.textContent = solvedHere ? 'Copy Answer' : 'Copy Text';
        copyBtn.addEventListener('click', () => {
          const out = solvedHere
            ? `${solvedHere.target} = ${S.formatNumber(solvedHere.value)}${solvedHere.unit ? ' ' + solvedHere.unit : ''}`
            : node.text;
          navigator.clipboard?.writeText(out);
          showToast('Copied');
        });
        dom.traceOptions.appendChild(copyBtn);
      }
    }

    renderVarsStrip();
    applyTraceHighlights();

    if (dom.traceAutoStep.checked && canAutoStep && recommendedEdge && !state.traceHistory.includes(recommendedEdge.to)) {
      autoStepTimer = setTimeout(() => {
        if (state.traceActive) advanceTrace(recommendedEdge.to);
      }, 480);
    }
  }

  function applyTraceHighlights() {
    const currId = state.traceHistory[state.traceHistory.length - 1];
    const visited = new Set(state.traceHistory);
    dom.nodesLayer.querySelectorAll('.flow-node').forEach((el) => {
      const id = el.dataset.nodeId;
      el.classList.remove('trace-active', 'trace-dimmed');
      if (id === currId) el.classList.add('trace-active');
      else if (!visited.has(id)) el.classList.add('trace-dimmed');
    });
  }

  /* =========================================================================
   * DIAGNOSTICS, ERROR CATCHING & INTERACTIVE SAMPLES
   * ========================================================================= */
  function refreshDiagnostics() {
    if (!D) return;
    state.diagAnalysis = D.analyzeDiagram(state);
    renderDiagnosticsUi();
  }

  function setDiagTab(which) {
    const showRuntime = which === 'runtime';
    $('diag-tab-checks').classList.toggle('active', !showRuntime);
    $('diag-tab-runtime').classList.toggle('active', showRuntime);
    dom.diagChecksList.classList.toggle('hidden', showRuntime);
    dom.diagRuntimeList.classList.toggle('hidden', !showRuntime);
  }

  function renderDiagnosticsUi() {
    if (!dom.btnDiag || !D) return;
    const a = state.diagAnalysis;
    const rt = D.getRuntimeLog();
    const totalErrors = a.errorCount + rt.filter((r) => r.level === 'error').length;
    const totalWarns = a.warnCount + rt.filter((r) => r.level === 'warn').length;

    dom.btnDiag.classList.remove('has-err', 'has-warn', 'all-ok');
    if (totalErrors > 0) {
      dom.btnDiag.classList.add('has-err');
      dom.btnDiag.textContent = `✕ ${totalErrors}`;
    } else if (totalWarns > 0) {
      dom.btnDiag.classList.add('has-warn');
      dom.btnDiag.textContent = `⚠ ${totalWarns}`;
    } else {
      dom.btnDiag.classList.add('all-ok');
      dom.btnDiag.textContent = '✓';
    }

    dom.diagChecksCount.textContent = a.issues.length;
    dom.diagRuntimeCount.textContent = rt.length;

    dom.diagChecksList.innerHTML = '';
    if (!a.issues.length) {
      dom.diagChecksList.innerHTML = '<div class="diag-empty">✓ No diagram or formula errors found.</div>';
    } else {
      a.issues.forEach((iss) => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = `diag-item ${iss.severity === 'error' ? 'err' : 'warn'}`;
        item.innerHTML = `
          <div class="diag-item-title">
            <span>${M.escapeHtml(iss.title)}</span>
            <span style="font-family:var(--font-mono);font-size:9px;text-transform:uppercase;">${iss.severity}</span>
          </div>
          <div class="diag-item-msg">${M.escapeHtml(iss.message)}</div>`;
        item.addEventListener('click', (e) => {
          e.stopPropagation();
          if (iss.nodeId) {
            const node = state.nodes.find((n) => n.id === iss.nodeId);
            selectItem('node', iss.nodeId, true);
            if (node) ensureNodeVisible(node);
            if (iss.openLogic) {
              $('node-logic-drawer').classList.remove('hidden');
              $('node-logic-chev').textContent = '▾';
            }
          } else if (iss.edgeId) {
            selectItem('edge', iss.edgeId, true);
            if (iss.openLogic) {
              $('edge-logic-drawer').classList.remove('hidden');
              $('edge-logic-chev').textContent = '▾';
            }
          }
          if (isMobile()) dom.diagPanel.classList.add('hidden');
        });
        dom.diagChecksList.appendChild(item);
      });
    }

    dom.diagRuntimeList.innerHTML = '';
    if (!rt.length) {
      dom.diagRuntimeList.innerHTML = '<div class="diag-empty">No runtime or calculation errors captured.</div>';
    } else {
      rt.forEach((entry) => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = `diag-item ${entry.level === 'error' ? 'err' : 'warn'}`;
        item.innerHTML = `
          <div class="diag-item-title">
            <span>[${M.escapeHtml(entry.source)}]</span>
            <span style="font-family:var(--font-mono);font-size:9px;color:var(--ink-muted);">${M.escapeHtml(entry.time)}</span>
          </div>
          <div class="diag-item-msg">${M.escapeHtml(entry.message)}</div>`;
        item.addEventListener('click', (e) => {
          e.stopPropagation();
          if (entry.nodeId) {
            const node = state.nodes.find((n) => n.id === entry.nodeId);
            if (node) { selectItem('node', entry.nodeId, true); ensureNodeVisible(node); }
          }
        });
        dom.diagRuntimeList.appendChild(item);
      });
    }
  }

  function loadSample(sample) {
    try {
      const normalized = S.normalizeDiagramJson(sample);
      loadDiagram(null, normalized.title, normalized.nodes, normalized.edges, normalized.variables);
      if (normalized.needsLayout) {
        autoLayout(true);
        state.history = [JSON.stringify({ variables: state.variables, nodes: state.nodes, edges: state.edges })];
        state.historyIndex = 0;
        updateHistoryButtons();
      }
      showToast(`Loaded "${normalized.title}" — press Trace to try!`);
      if (isMobile()) closeSidebar();
    } catch (err) {
      D.recordRuntime('error', 'Sample', err.message || 'Failed to load sample');
      showToast('Failed to load sample (see Diagnostics)');
    }
  }

  function renderSamplesList() {
    if (!dom.samplesList) return;
    const samples = C.SAMPLES || [C.SIMPLE_EXAMPLE];
    if (dom.samplesCount) dom.samplesCount.textContent = samples.length;
    dom.samplesList.innerHTML = '';
    samples.forEach((smp) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sample-card';
      const tagClass = smp.tag === 'Debug' ? 'sample-tag tag-debug' : 'sample-tag';
      btn.innerHTML = `
        <div class="sample-head">
          <span class="sample-title">${M.escapeHtml(smp.title)}</span>
          <span class="${tagClass}">${M.escapeHtml(smp.tag || 'Sample')}</span>
        </div>
        <div class="sample-desc">${M.escapeHtml(smp.desc || '')}</div>`;
      btn.addEventListener('click', () => loadSample(smp));
      dom.samplesList.appendChild(btn);
    });
  }

  /* =========================================================================
   * AI JSON IMPORT MODAL & PERSISTENCE
   * ========================================================================= */
  function openImportModal() {
    dom.importErr.classList.add('hidden');
    dom.importModal.classList.remove('hidden');
    setTimeout(() => dom.importTextarea.focus(), 30);
  }

  function closeImportModal() {
    dom.importModal.classList.add('hidden');
  }

  function runJsonImport(rawText, forceLayout) {
    try {
      const parsed = S.normalizeDiagramJson(rawText);
      loadDiagram(null, parsed.title, parsed.nodes, parsed.edges, parsed.variables);
      if (parsed.needsLayout || forceLayout) {
        autoLayout(true);
        state.history = [JSON.stringify({ variables: state.variables, nodes: state.nodes, edges: state.edges })];
        state.historyIndex = 0;
        updateHistoryButtons();
      }
      closeImportModal();
      dom.importTextarea.value = '';
      showToast(`Imported "${parsed.title}" (${parsed.nodes.length} shapes)`);
    } catch (err) {
      const msg = err.message || 'Invalid JSON format.';
      dom.importErr.textContent = msg;
      dom.importErr.classList.remove('hidden');
      D.recordRuntime('error', 'Import', msg);
    }
  }

  function loadSavedList() {
    try { state.savedDiagrams = JSON.parse(localStorage.getItem(C.STORAGE_KEY) || '[]'); }
    catch { state.savedDiagrams = []; }
    renderSavedList();
  }

  function saveDiagram() {
    const title = dom.titleInput.value.trim() || 'Untitled Diagram';
    state.title = title;
    if (!state.currentId) state.currentId = nextId('diag');
    const now = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    const record = {
      id: state.currentId, title, variables: deepClone(state.variables),
      nodes: deepClone(state.nodes), edges: deepClone(state.edges), date: now
    };
    const idx = state.savedDiagrams.findIndex((d) => d.id === state.currentId);
    if (idx !== -1) state.savedDiagrams[idx] = record;
    else state.savedDiagrams.unshift(record);
    localStorage.setItem(C.STORAGE_KEY, JSON.stringify(state.savedDiagrams));
    renderSavedList();
    markUnsaved(false);
    showToast('Saved locally');
  }

  function renderSavedList() {
    dom.savedCount.textContent = state.savedDiagrams.length;
    dom.savedList.innerHTML = '';
    if (!state.savedDiagrams.length) {
      dom.savedList.innerHTML = '<div style="font-family:var(--font-mono);font-size:11px;color:var(--ink-muted);padding:8px;border:1px dashed var(--border);border-radius:3px;">No saved diagrams yet.</div>';
      return;
    }
    state.savedDiagrams.forEach((item) => {
      const card = document.createElement('div');
      card.className = `saved-card${item.id === state.currentId ? ' active' : ''}`;
      card.innerHTML = `
        <div class="saved-title">${M.escapeHtml(item.title)}</div>
        <div class="saved-row">
          <span>${item.nodes.length} shapes · ${item.date}</span>
          <button data-del="1" class="btn btn-danger btn-sm btn-mono" style="height:20px;padding:0 5px;">✕</button>
        </div>`;
      card.addEventListener('click', (e) => {
        if (e.target.dataset.del) {
          e.stopPropagation();
          state.savedDiagrams = state.savedDiagrams.filter((d) => d.id !== item.id);
          localStorage.setItem(C.STORAGE_KEY, JSON.stringify(state.savedDiagrams));
          if (state.currentId === item.id) state.currentId = null;
          renderSavedList();
          showToast('Deleted');
          return;
        }
        loadDiagram(item.id, item.title, item.nodes, item.edges, item.variables || {});
        if (isMobile()) closeSidebar();
      });
      dom.savedList.appendChild(card);
    });
  }

  function loadDiagram(id, title, nodes, edges, variables = {}) {
    state.currentId = id;
    state.title = title;
    state.variables = deepClone(variables || {});
    dom.titleInput.value = title;
    syncTitleWidth();
    state.nodes = deepClone(nodes);
    state.edges = deepClone(edges);
    state.selected = null;
    state.editingNodeId = null;
    clearPendingConnect();
    stopTrace();
    state.history = [JSON.stringify({ variables: state.variables, nodes: state.nodes, edges: state.edges })];
    state.historyIndex = 0;
    updateHistoryButtons();
    renderAll();
    syncInspector();
    requestAnimationFrame(fitToView);
    renderSavedList();
    markUnsaved(false);
  }

  /* Shape Palette, Hover Tooltips, Swatches & Visual Syntax Table */
  function showShapeTooltip(def, rect) {
    if (isMobile()) return;
    const vis = G.resolveNodeVisuals(def.defaultFill);
    dom.tooltip.innerHTML = `
      <div class="tooltip-head">
        <div style="width:42px;height:28px;position:relative;flex-shrink:0;">${G.buildShapeSvg(def.type, 42, 28, vis.fill, false, vis.stroke)}</div>
        <div>
          <div class="shape-name">${def.name}</div>
          <div class="shape-sub">${def.shortMeaning}</div>
        </div>
      </div>
      <div class="tooltip-desc">${def.fullDesc}</div>
      <div class="tooltip-ex">${def.example}</div>`;
    dom.tooltip.classList.remove('hidden');
    const tipH = dom.tooltip.offsetHeight || 120;
    dom.tooltip.style.left = `${rect.right + 10}px`;
    dom.tooltip.style.top = `${Math.max(54, Math.min(window.innerHeight - tipH - 12, rect.top))}px`;
  }

  function hideShapeTooltip() { dom.tooltip.classList.add('hidden'); }

  function renderPalette() {
    dom.paletteFlow.innerHTML = '';
    dom.paletteLogic.innerHTML = '';
    C.SHAPE_DEFS.forEach((def) => {
      const vis = G.resolveNodeVisuals(def.defaultFill);
      const card = document.createElement('div');
      card.draggable = true;
      card.className = 'shape-card';
      card.innerHTML = `
        <div class="shape-thumb">${G.buildShapeSvg(def.type, 38, 28, vis.fill, false, vis.stroke)}</div>
        <div class="shape-meta">
          <div class="shape-name">${def.name}</div>
          <div class="shape-sub">${def.shortMeaning}</div>
        </div>`;
      card.addEventListener('mouseenter', () => showShapeTooltip(def, card.getBoundingClientRect()));
      card.addEventListener('mouseleave', hideShapeTooltip);
      card.addEventListener('dragstart', (e) => {
        hideShapeTooltip();
        e.dataTransfer.setData('text/mermaid-shape', def.type);
        e.dataTransfer.effectAllowed = 'copy';
      });
      card.addEventListener('click', () => {
        hideShapeTooltip();
        const rect = dom.canvasContainer.getBoundingClientRect();
        const cx = (rect.width / 2 - state.pan.x) / state.zoom - def.defaultW / 2 + (addCascade * 22) % 110;
        const cy = (rect.height / 2 - state.pan.y) / state.zoom - def.defaultH / 2 + (addCascade * 22) % 110;
        addCascade++;
        addNode(def, snapVal(cx), snapVal(cy));
      });
      (def.group === 'logic' ? dom.paletteLogic : dom.paletteFlow).appendChild(card);
    });
  }

  function renderSwatches() {
    dom.colorSwatches.innerHTML = '';
    const dark = G.isDarkMode();
    const selNode = state.selected?.kind === 'node' ? state.nodes.find((n) => n.id === state.selected.id) : null;
    const selUpper = selNode ? String(selNode.fill || '').toUpperCase() : '';

    C.COLOR_SWATCHES.forEach((sw) => {
      const hex = dark ? sw.dark : sw.light;
      const isActive = selUpper === sw.light.toUpperCase() || selUpper === sw.dark.toUpperCase();
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `swatch-btn${isActive ? ' active' : ''}`;
      b.style.backgroundColor = hex;
      b.title = sw.name;
      b.setAttribute('aria-label', sw.name);
      if (isActive) {
        const tickColor = G.hexLuminance(hex) < 135 ? '#EAEAEA' : '#222222';
        b.innerHTML = `<svg viewBox="0 0 16 16" style="width:12px;height:12px;" fill="none" stroke="${tickColor}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 8.5 6.5 11.5 12.5 4.5"/></svg>`;
      }
      b.addEventListener('click', () => {
        const n = state.nodes.find((x) => x.id === state.selected?.id);
        if (!n) return;
        n.fill = sw.light;
        dom.inspCustomColor.value = hex;
        dom.inspColorHex.textContent = hex.toUpperCase();
        pushHistory();
        renderSwatches();
        renderNodes();
      });
      dom.colorSwatches.appendChild(b);
    });
  }

  function renderSyntaxTable(containerEl, examples, targetInput) {
    containerEl.innerHTML = '';
    examples.forEach((ex) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'syntax-row';
      row.title = `Click to insert ${ex.insert}`;
      row.innerHTML = `
        <span class="syntax-code">${M.escapeHtml(ex.code)}</span>
        <span class="syntax-preview">${M.formatRichText(ex.preview, true)}</span>`;
      row.addEventListener('click', () => insertIntoField(targetInput, ex.insert));
      containerEl.appendChild(row);
    });
  }

  /* PWA Service Worker & Install Prompt */
  function initPwa() {
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      dom.btnInstall.classList.remove('hidden');
    });
    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      dom.btnInstall.classList.add('hidden');
      showToast('App installed');
    });
  }

  function bindUI() {
    Object.assign(dom, {
      titleInput: $('diagram-title-input'),
      titleSizer: $('title-sizer'),
      saveBadge: $('save-status-badge'),
      sidebar: $('left-sidebar'),
      paletteFlow: $('shape-palette-flow'),
      paletteLogic: $('shape-palette-logic'),
      samplesList: $('samples-list'),
      samplesCount: $('samples-count'),
      savedList: $('saved-list'),
      savedCount: $('saved-count'),
      canvasContainer: $('canvas-container'),
      worldLayer: $('world-layer'),
      edgesGroup: $('edges-group'),
      tempEdge: $('temp-edge'),
      edgeLabelsLayer: $('edge-labels-layer'),
      nodesLayer: $('nodes-layer'),
      zoomLevel: $('zoom-level'),
      connectBanner: $('connect-banner'),
      helpPopover: $('help-popover'),
      tooltip: $('shape-hover-tooltip'),
      backdrop: $('drawer-backdrop'),
      toast: $('toast'),
      btnUndo: $('btn-undo'),
      btnRedo: $('btn-redo'),
      menuUndo: $('menu-undo'),
      menuRedo: $('menu-redo'),
      btnTheme: $('btn-theme'),
      iconMoon: $('icon-moon'),
      iconSun: $('icon-sun'),
      btnTrace: $('btn-trace'),
      iconTracePlay: $('icon-trace-play'),
      iconTraceStop: $('icon-trace-stop'),
      traceBtnLabel: $('trace-btn-label'),
      btnInstall: $('menu-install'),
      btnMobileEdit: $('btn-mobile-edit'),
      exportDropdown: $('export-dropdown'),
      moreDropdown: $('more-dropdown'),
      menuGridLabel: $('menu-grid-label'),
      btnDiag: $('btn-diag'),
      diagPanel: $('diag-panel'),
      diagChecksList: $('diag-checks-list'),
      diagRuntimeList: $('diag-runtime-list'),
      diagChecksCount: $('diag-checks-count'),
      diagRuntimeCount: $('diag-runtime-count'),
      traceBar: $('trace-bar'),
      traceCrumbs: $('trace-breadcrumbs'),
      traceAutoStep: $('trace-auto-step'),
      traceVarsStrip: $('trace-vars-strip'),
      traceStepType: $('trace-step-type'),
      traceCurrent: $('trace-current-label'),
      traceOptions: $('trace-options'),
      traceDetailBox: $('trace-detail-box'),
      inspector: $('right-inspector'),
      inspTitle: $('inspector-title'),
      inspNode: $('insp-node'),
      inspEdge: $('insp-edge'),
      inspNodeText: $('insp-node-text'),
      inspLogicTarget: $('insp-logic-target'),
      inspLogicUnit: $('insp-logic-unit'),
      inspLogicExpr: $('insp-logic-expr'),
      inspLogicRequires: $('insp-logic-requires'),
      inspAutoMath: $('insp-auto-math'),
      inspNodeShape: $('insp-node-shape'),
      inspNodeW: $('insp-node-w'),
      inspNodeH: $('insp-node-h'),
      inspCustomColor: $('insp-custom-color'),
      inspColorHex: $('insp-color-hex'),
      colorSwatches: $('insp-color-swatches'),
      inspEdgeLabel: $('insp-edge-label'),
      inspEdgeCond: $('insp-edge-condition'),
      inspEdgeArrow: $('insp-edge-arrow'),
      inspEdgeSPort: $('insp-edge-sport'),
      inspEdgeTPort: $('insp-edge-tport'),
      importModal: $('import-modal'),
      importTextarea: $('import-json-textarea'),
      importAutoLayout: $('import-auto-layout'),
      importErr: $('import-error-msg')
    });

    // Math Symbol Grid & Syntax Tables
    const nBar = $('insp-math-bar');
    C.MATH_SNIPPETS.forEach((sn) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'math-sym-btn';
      b.textContent = sn.label; b.title = `Insert ${sn.insert}`;
      b.addEventListener('click', () => insertIntoField(dom.inspNodeText, sn.insert));
      nBar.appendChild(b);
    });

    const eBar = $('insp-edge-math-bar');
    C.EDGE_MATH_SNIPPETS.forEach((sn) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn btn-sm btn-mono'; b.textContent = sn;
      b.addEventListener('click', () => insertIntoField(dom.inspEdgeLabel, sn));
      eBar.appendChild(b);
    });

    renderSyntaxTable($('node-syntax-table'), C.SYNTAX_EXAMPLES, dom.inspNodeText);
    renderSyntaxTable($('edge-syntax-table'), C.EDGE_SYNTAX_EXAMPLES, dom.inspEdgeLabel);

    [['btn-toggle-node-logic', 'node-logic-drawer', 'node-logic-chev'],
     ['btn-toggle-node-math',  'node-math-drawer',  'node-math-chev'],
     ['btn-toggle-edge-logic', 'edge-logic-drawer', 'edge-logic-chev'],
     ['btn-toggle-edge-math',  'edge-math-drawer',  'edge-math-chev']].forEach(([btnId, drId, chId]) => {
      $(btnId).addEventListener('click', () => {
        const hidden = $(drId).classList.toggle('hidden');
        $(chId).textContent = hidden ? '▸' : '▾';
      });
    });

    // Sidebar tabs
    $('tab-shapes').addEventListener('click', () => {
      $('tab-shapes').classList.add('active'); $('tab-saved').classList.remove('active');
      $('panel-shapes').classList.remove('hidden'); $('panel-saved').classList.add('hidden');
    });
    $('tab-saved').addEventListener('click', () => {
      $('tab-saved').classList.add('active'); $('tab-shapes').classList.remove('active');
      $('panel-saved').classList.remove('hidden'); $('panel-shapes').classList.add('hidden');
    });

    // Topbar & Menus
    $('btn-toggle-sidebar').addEventListener('click', () => { dom.sidebar.classList.contains('hidden') ? openSidebar() : closeSidebar(); });
    $('btn-mobile-add').addEventListener('click', () => { $('tab-shapes').click(); openSidebar(); });
    dom.btnMobileEdit.addEventListener('click', () => { if (state.selected) syncInspector(); });
    $('btn-close-inspector').addEventListener('click', () => { dom.inspector.classList.add('hidden'); syncBackdrop(); });
    dom.backdrop.addEventListener('click', () => { closeSidebar(); dom.inspector.classList.add('hidden'); syncBackdrop(); });

    dom.btnUndo.addEventListener('click', undo);
    dom.btnRedo.addEventListener('click', redo);
    dom.btnTheme.addEventListener('click', () => applyTheme(!G.isDarkMode()));
    dom.btnTrace.addEventListener('click', () => (state.traceActive ? stopTrace() : startTrace()));
    $('btn-save').addEventListener('click', saveDiagram);
    $('btn-import-modal').addEventListener('click', openImportModal);
    $('menu-import').addEventListener('click', openImportModal);
    $('btn-cancel-connect').addEventListener('click', () => { clearPendingConnect(); renderNodes(); });

    const closeDropdowns = () => {
      dom.exportDropdown.classList.add('hidden');
      dom.moreDropdown.classList.add('hidden');
      dom.helpPopover.classList.add('hidden');
      dom.diagPanel.classList.add('hidden');
    };
    $('btn-export-menu').addEventListener('click', (e) => {
      e.stopPropagation();
      const wasHidden = dom.exportDropdown.classList.contains('hidden');
      closeDropdowns();
      if (wasHidden) dom.exportDropdown.classList.remove('hidden');
    });
    $('btn-more-menu').addEventListener('click', (e) => {
      e.stopPropagation();
      const wasHidden = dom.moreDropdown.classList.contains('hidden');
      closeDropdowns();
      if (wasHidden) dom.moreDropdown.classList.remove('hidden');
    });
    $('btn-help').addEventListener('click', (e) => {
      e.stopPropagation();
      const wasHidden = dom.helpPopover.classList.contains('hidden');
      closeDropdowns();
      if (wasHidden) dom.helpPopover.classList.remove('hidden');
    });
    window.addEventListener('click', closeDropdowns);

    // Import Modal Controls
    $('btn-close-import').addEventListener('click', closeImportModal);
    $('btn-cancel-import').addEventListener('click', closeImportModal);
    dom.importModal.addEventListener('click', (e) => { if (e.target === dom.importModal) closeImportModal(); });
    $('btn-import-apply').addEventListener('click', () => runJsonImport(dom.importTextarea.value, dom.importAutoLayout.checked));
    $('imp-json-file').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        dom.importTextarea.value = reader.result;
        runJsonImport(reader.result, false);
      };
      reader.readAsText(file);
      e.target.value = '';
    });
    $('btn-copy-ai-schema').addEventListener('click', () => {
      navigator.clipboard?.writeText(C.AI_SCHEMA_PROMPT);
      showToast('AI Schema prompt copied!');
    });

    // More Menu Actions
    $('menu-layout').addEventListener('click', () => autoLayout(false));
    $('menu-grid').addEventListener('click', () => {
      state.snapToGrid = !state.snapToGrid;
      dom.menuGridLabel.textContent = state.snapToGrid ? 'On' : 'Off';
      showToast(`Grid Snap: ${state.snapToGrid ? 'On' : 'Off'}`);
    });
    $('menu-new').addEventListener('click', () => {
      loadDiagram(null, 'Untitled Diagram', [
        { id: nextId('n'), type: 'stadium', x: 260, y: 80, w: 168, h: 52, text: 'Start', fill: '#EDE9FE', dashed: false, fontSize: 13, autoMath: true }
      ], []);
    });
    $('menu-example').addEventListener('click', () => {
      $('tab-saved').click();
      openSidebar();
    });
    $('btn-new-blank').addEventListener('click', () => { $('menu-new').click(); if (isMobile()) closeSidebar(); });

    dom.btnInstall.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      dom.btnInstall.classList.add('hidden');
    });

    // Exports & Mobile Overflow Mirror
    $('exp-png').addEventListener('click', () => { finishInlineEdit(); selectItem(null, null); X.exportPng(state, showToast); });
    $('exp-svg').addEventListener('click', () => X.exportSvg(state, showToast));
    $('exp-mmd').addEventListener('click', () => X.exportMmd(state, showToast));
    $('exp-json').addEventListener('click', () => X.exportJson(state, showToast));
    $('menu-undo').addEventListener('click', (e) => { e.stopPropagation(); undo(); });
    $('menu-redo').addEventListener('click', (e) => { e.stopPropagation(); redo(); });
    $('menu-exp-png').addEventListener('click', () => { finishInlineEdit(); selectItem(null, null); X.exportPng(state, showToast); });
    $('menu-exp-svg').addEventListener('click', () => X.exportSvg(state, showToast));
    $('menu-exp-mmd').addEventListener('click', () => X.exportMmd(state, showToast));
    $('menu-exp-json').addEventListener('click', () => X.exportJson(state, showToast));

    // Version Badges
    const ver = window.MermaidApp.VERSION || '';
    document.querySelectorAll('.app-version').forEach((el) => { el.textContent = ver; });

    // Diagnostics Panel Bindings
    dom.btnDiag.addEventListener('click', (e) => {
      e.stopPropagation();
      const wasHidden = dom.diagPanel.classList.contains('hidden');
      closeDropdowns();
      if (wasHidden) {
        refreshDiagnostics();
        // Auto-focus Runtime tab if diagram is clean but runtime errors exist
        if (state.diagAnalysis.issues.length === 0 && D.getRuntimeLog().length > 0) setDiagTab('runtime');
        else setDiagTab('checks');
        dom.diagPanel.classList.remove('hidden');
      }
    });
    dom.diagPanel.addEventListener('click', (e) => e.stopPropagation());
    $('btn-diag-close').addEventListener('click', () => dom.diagPanel.classList.add('hidden'));
    $('diag-tab-checks').addEventListener('click', () => setDiagTab('checks'));
    $('diag-tab-runtime').addEventListener('click', () => setDiagTab('runtime'));
    $('btn-diag-clear').addEventListener('click', () => { D.clearRuntime(); showToast('Runtime log cleared'); });
    $('btn-diag-copy').addEventListener('click', () => {
      navigator.clipboard?.writeText(D.buildErrorReport(state, state.diagAnalysis));
      showToast('Diagnostics report copied');
    });

    D.installGlobalCatchers();
    D.onChange(() => {
      renderDiagnosticsUi();
      const latest = D.getRuntimeLog()[0];
      if (latest && latest.level === 'error') showToast(`${latest.source}: ${latest.message.slice(0, 60)}`);
    });

    // Trace controls
    $('btn-trace-close').addEventListener('click', stopTrace);
    $('btn-trace-back').addEventListener('click', () => {
      clearTimeout(autoStepTimer);
      if (state.traceHistory.length > 1) { state.traceHistory.pop(); renderTraceStep(); }
    });
    $('btn-trace-restart').addEventListener('click', () => {
      clearTimeout(autoStepTimer);
      state.solveVars = {};
      state.solvedNodes = {};
      state.solveLog = [`=== ${state.title} ===`];
      if (state.traceHistory.length) {
        state.traceHistory = [state.traceHistory[0]];
        renderNodes();
        renderTraceStep();
      }
    });
    $('btn-trace-copy-log').addEventListener('click', () => {
      const vars = Object.entries(state.solveVars)
        .map(([k, v]) => `  ${k} = ${S.isKnownValue(v) ? (typeof v === 'number' ? S.formatNumber(v) : v) : 'missing'}`)
        .join('\n');
      const report = `${state.solveLog.join('\n')}${vars ? '\n\nFinal Variables:\n' + vars : ''}`;
      navigator.clipboard?.writeText(report);
      showToast('Worked steps copied');
    });

    // Zoom controls
    $('btn-zoom-in').addEventListener('click', () => { state.zoom = Math.min(2.5, state.zoom + 0.15); applyWorldTransform(); });
    $('btn-zoom-out').addEventListener('click', () => { state.zoom = Math.max(0.25, state.zoom - 0.15); applyWorldTransform(); });
    $('btn-zoom-fit').addEventListener('click', fitToView);

    // Node Inspector controls
    dom.inspNodeText.addEventListener('input', () => {
      const n = state.nodes.find((x) => x.id === state.selected?.id);
      if (!n) return; n.text = dom.inspNodeText.value; markUnsaved(true); renderNodes();
    });
    dom.inspNodeText.addEventListener('change', pushHistory);

    const ensureLogic = (n) => (n.logic = n.logic || {});
    dom.inspLogicTarget.addEventListener('input', () => {
      const n = state.nodes.find((x) => x.id === state.selected?.id);
      if (!n) return; ensureLogic(n).target = dom.inspLogicTarget.value.trim(); markUnsaved(true); refreshDiagnostics(); renderNodes();
    });
    dom.inspLogicTarget.addEventListener('change', pushHistory);
    dom.inspLogicUnit.addEventListener('input', () => {
      const n = state.nodes.find((x) => x.id === state.selected?.id);
      if (!n) return; ensureLogic(n).unit = dom.inspLogicUnit.value.trim(); markUnsaved(true);
    });
    dom.inspLogicUnit.addEventListener('change', pushHistory);
    dom.inspLogicExpr.addEventListener('input', () => {
      const n = state.nodes.find((x) => x.id === state.selected?.id);
      if (!n) return; ensureLogic(n).expr = dom.inspLogicExpr.value.trim();
      updateExprStatus(dom.inspLogicExpr.value, $('insp-logic-expr-status'));
      markUnsaved(true); refreshDiagnostics(); renderNodes();
    });
    dom.inspLogicExpr.addEventListener('change', pushHistory);

    dom.inspLogicRequires.addEventListener('input', () => {
      const n = state.nodes.find((x) => x.id === state.selected?.id);
      if (!n) return;
      const list = dom.inspLogicRequires.value.split(',').map((s) => s.trim()).filter(Boolean);
      const lg = ensureLogic(n);
      if (n.type === 'gate_and') lg.requires = list;
      else lg.anyOf = list;
      markUnsaved(true); refreshDiagnostics(); renderNodes();
    });
    dom.inspLogicRequires.addEventListener('change', pushHistory);

    $('btn-add-logic-input').addEventListener('click', () => {
      const n = state.nodes.find((x) => x.id === state.selected?.id);
      if (!n) return;
      const lg = ensureLogic(n);
      lg.inputs = lg.inputs || [];
      lg.inputs.push({ var: `x${lg.inputs.length + 1}`, label: `Value ${lg.inputs.length + 1}`, unit: '' });
      pushHistory();
      renderLogicInputsEditor(n);
      renderAll();
    });

    dom.inspAutoMath.addEventListener('change', () => {
      const n = state.nodes.find((x) => x.id === state.selected?.id);
      if (!n) return; n.autoMath = dom.inspAutoMath.checked; pushHistory(); renderNodes();
    });
    dom.inspNodeShape.addEventListener('change', () => {
      const n = state.nodes.find((x) => x.id === state.selected?.id);
      if (!n) return;
      n.type = dom.inspNodeShape.value;
      if (n.type === 'circle') { const s = Math.max(66, Math.min(n.w, n.h)); n.w = s; n.h = s; }
      pushHistory(); renderAll(); syncInspector();
    });

    const applyDimInput = () => {
      const n = state.nodes.find((x) => x.id === state.selected?.id);
      if (!n) return;
      const w = Math.max(50, Math.min(900, Number(dom.inspNodeW.value) || n.w));
      const h = Math.max(40, Math.min(700, Number(dom.inspNodeH.value) || n.h));
      n.w = w; n.h = h;
      if (n.type === 'circle') { const s = Math.max(w, h); n.w = s; n.h = s; dom.inspNodeW.value = s; dom.inspNodeH.value = s; }
      markUnsaved(true); renderAll();
    };
    dom.inspNodeW.addEventListener('input', applyDimInput);
    dom.inspNodeH.addEventListener('input', applyDimInput);
    dom.inspNodeW.addEventListener('change', pushHistory);
    dom.inspNodeH.addEventListener('change', pushHistory);

    document.querySelectorAll('[data-sizepreset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const n = state.nodes.find((x) => x.id === state.selected?.id);
        if (n) applySizePreset(n, btn.dataset.sizepreset);
      });
    });
    $('btn-fit-text').addEventListener('click', () => {
      const n = state.nodes.find((x) => x.id === state.selected?.id);
      if (n) fitNodeToText(n);
    });

    dom.inspCustomColor.addEventListener('input', () => {
      const n = state.nodes.find((x) => x.id === state.selected?.id);
      if (!n) return;
      n.fill = dom.inspCustomColor.value;
      dom.inspColorHex.textContent = n.fill.toUpperCase();
      renderSwatches(); renderNodes();
    });
    dom.inspCustomColor.addEventListener('change', pushHistory);
    $('btn-node-solid').addEventListener('click', () => {
      const n = state.nodes.find((x) => x.id === state.selected?.id);
      if (!n) return; n.dashed = false; pushHistory(); renderNodes();
    });
    $('btn-node-dashed').addEventListener('click', () => {
      const n = state.nodes.find((x) => x.id === state.selected?.id);
      if (!n) return; n.dashed = true; pushHistory(); renderNodes();
    });
    document.querySelectorAll('[data-fontsize]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const n = state.nodes.find((x) => x.id === state.selected?.id);
        if (!n) return; n.fontSize = Number(btn.dataset.fontsize); pushHistory(); renderNodes();
      });
    });
    $('btn-dup-node').addEventListener('click', duplicateSelectedNode);
    $('btn-del-node').addEventListener('click', deleteSelected);

    // Edge Inspector controls
    dom.inspEdgeLabel.addEventListener('input', () => {
      const e = state.edges.find((x) => x.id === state.selected?.id);
      if (!e) return; e.label = dom.inspEdgeLabel.value; markUnsaved(true); renderEdges();
    });
    dom.inspEdgeLabel.addEventListener('change', pushHistory);

    document.querySelectorAll('[data-quickedge]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const e = state.edges.find((x) => x.id === state.selected?.id);
        if (!e) return;
        e.label = btn.dataset.quickedge;
        dom.inspEdgeLabel.value = e.label;
        if (e.label === 'Yes') { e.kind = 'yes'; e.dashed = false; }
        else if (e.label === 'No' || e.label === 'Missing') { e.kind = 'no'; e.dashed = true; }
        pushHistory(); renderEdges(); syncInspector();
      });
    });

    document.querySelectorAll('[data-edgekind]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const e = state.edges.find((x) => x.id === state.selected?.id);
        if (!e) return;
        e.kind = btn.dataset.edgekind;
        e.dashed = (e.kind === 'no' || e.kind === 'fallback');
        pushHistory(); renderEdges(); syncInspector();
      });
    });

    dom.inspEdgeCond.addEventListener('input', () => {
      const e = state.edges.find((x) => x.id === state.selected?.id);
      if (!e) return;
      e.condition = dom.inspEdgeCond.value.trim();
      updateExprStatus(e.condition, $('insp-edge-cond-status'));
      markUnsaved(true); refreshDiagnostics();
    });
    dom.inspEdgeCond.addEventListener('change', pushHistory);

    document.querySelectorAll('[data-edgeroute]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const e = state.edges.find((x) => x.id === state.selected?.id);
        if (!e) return; e.route = btn.dataset.edgeroute; pushHistory(); renderEdges();
      });
    });
    $('btn-edge-solid').addEventListener('click', () => {
      const e = state.edges.find((x) => x.id === state.selected?.id);
      if (!e) return; e.dashed = false; pushHistory(); renderEdges();
    });
    $('btn-edge-dashed').addEventListener('click', () => {
      const e = state.edges.find((x) => x.id === state.selected?.id);
      if (!e) return; e.dashed = true; pushHistory(); renderEdges();
    });
    dom.inspEdgeArrow.addEventListener('change', () => {
      const e = state.edges.find((x) => x.id === state.selected?.id);
      if (!e) return; e.arrow = dom.inspEdgeArrow.value; pushHistory(); renderEdges();
    });
    dom.inspEdgeSPort.addEventListener('change', () => {
      const e = state.edges.find((x) => x.id === state.selected?.id);
      if (!e) return; e.sourcePort = dom.inspEdgeSPort.value; pushHistory(); renderEdges();
    });
    dom.inspEdgeTPort.addEventListener('change', () => {
      const e = state.edges.find((x) => x.id === state.selected?.id);
      if (!e) return; e.targetPort = dom.inspEdgeTPort.value; pushHistory(); renderEdges();
    });
    $('btn-flip-edge').addEventListener('click', () => {
      const e = state.edges.find((x) => x.id === state.selected?.id);
      if (!e) return;
      [e.from, e.to] = [e.to, e.from];
      [e.sourcePort, e.targetPort] = [e.targetPort, e.sourcePort];
      pushHistory(); renderEdges(); syncInspector();
    });
    $('btn-del-edge').addEventListener('click', deleteSelected);

    dom.titleInput.addEventListener('input', () => {
      state.title = dom.titleInput.value;
      syncTitleWidth(); markUnsaved(true);
    });

    // Global Keyboard Shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !dom.importModal.classList.contains('hidden')) { closeImportModal(); return; }
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.altKey && state.selected?.kind === 'node' && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        const n = state.nodes.find((x) => x.id === state.selected.id);
        if (!n) return;
        const step = e.shiftKey ? 20 : 10;
        if (e.key === 'ArrowRight') n.w = Math.min(900, n.w + step);
        if (e.key === 'ArrowLeft')  n.w = Math.max(60, n.w - step);
        if (e.key === 'ArrowDown')  n.h = Math.min(700, n.h + step);
        if (e.key === 'ArrowUp')    n.h = Math.max(40, n.h - step);
        if (n.type === 'circle') { const s = Math.max(n.w, n.h); n.w = s; n.h = s; }
        pushHistory(); renderAll(); syncInspector();
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelected(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicateSelectedNode(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveDiagram(); }
      else if (e.key === 'Escape') {
        if (state.traceActive) stopTrace();
        else { clearPendingConnect(); selectItem(null, null); }
      }
    });

    setupPointerListeners();
    if (isMobile()) dom.sidebar.classList.add('hidden');
  }

  window.addEventListener('DOMContentLoaded', () => {
    bindUI();
    initPwa();
    applyTheme(localStorage.getItem(C.THEME_KEY) === 'dark');
    renderSamplesList();
    loadSavedList();
    loadDiagram(null, C.SIMPLE_EXAMPLE.title, C.SIMPLE_EXAMPLE.nodes, C.SIMPLE_EXAMPLE.edges);
  });
})();