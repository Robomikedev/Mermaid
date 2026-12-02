(function () {
  const C = window.MermaidApp.CONSTANTS;
  const M = window.MermaidApp.Math;
  const G = window.MermaidApp.Geometry;
  const X = window.MermaidApp.Export;

  const state = {
    currentId: null,
    title: C.SIMPLE_EXAMPLE.title,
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
    history: [],
    historyIndex: -1,
    idCounter: 100
  };

  let deferredInstallPrompt = null;
  let addCascade = 0;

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
    toastTimer = setTimeout(() => dom.toast.classList.add('hidden'), 2000);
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
  }

  function pushHistory() {
    const snap = JSON.stringify({ nodes: state.nodes, edges: state.edges });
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

  function renderAll() {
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
      el.className = `flow-node${isSelected ? ' selected' : ''}${isEditing ? ' editing' : ''}`;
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

      const sk = node.type === 'parallelogram' ? Math.min(22, node.w * 0.14) / 2 : 0;
      const vis = G.resolveNodeVisuals(node.fill);
      const isPendingFrom = state.pendingConnect && state.pendingConnect.nodeId === node.id;

      el.innerHTML = `
        <div class="node-outline">
          ${G.buildShapeSvg(node.type, node.w, node.h, vis.fill, !!node.dashed, vis.stroke)}
          <div class="node-content ${padClass}" style="font-size:${node.fontSize || 13}px;color:${vis.text};">
            ${isEditing
              ? `<textarea class="inline-textarea">${M.escapeHtml(node.text)}</textarea>`
              : `<div style="width:100%;">${M.formatRichText(node.text, node.autoMath !== false)}</div>`}
          </div>
          <!-- 4 Edge Resize Strips -->
          <div class="resize-edge re-n" data-resize="n"></div>
          <div class="resize-edge re-s" data-resize="s"></div>
          <div class="resize-edge re-w" data-resize="w"></div>
          <div class="resize-edge re-e" data-resize="e"></div>
          <!-- 4 Connection Ports -->
          <div class="node-port${isPendingFrom && state.pendingConnect.port === 'top' ? ' port-active' : ''}" data-port="top" style="left:50%;top:0%;"></div>
          <div class="node-port${isPendingFrom && state.pendingConnect.port === 'right' ? ' port-active' : ''}" data-port="right" style="left:calc(100% - ${sk}px);top:50%;"></div>
          <div class="node-port${isPendingFrom && state.pendingConnect.port === 'bottom' ? ' port-active' : ''}" data-port="bottom" style="left:50%;top:100%;"></div>
          <div class="node-port${isPendingFrom && state.pendingConnect.port === 'left' ? ' port-active' : ''}" data-port="left" style="left:${sk}px;top:50%;"></div>
          <!-- 4 Corner Resize Handles -->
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
          if (state.selected?.kind === 'node' && state.selected.id === node.id) {
            dom.inspNodeText.value = node.text;
          }
          markUnsaved(true);
        });
        ta.addEventListener('keydown', (e) => {
          if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
            e.preventDefault();
            finishInlineEdit();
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
    const nodeMap = Object.fromEntries(state.nodes.map((n) => [n.id, n]));
    const pairCounts = {}, pairSeen = {};
    state.edges.forEach((e) => {
      const k = [e.from, e.to].sort().join('::');
      pairCounts[k] = (pairCounts[k] || 0) + 1;
    });

    for (const edge of state.edges) {
      const src = nodeMap[edge.from], tgt = nodeMap[edge.to];
      if (!src || !tgt) continue;
      const k = [edge.from, edge.to].sort().join('::');
      const idx = pairSeen[k] || 0; pairSeen[k] = idx + 1;
      const offset = pairCounts[k] > 1 ? (idx - (pairCounts[k] - 1) / 2) : 0;

      const { d, mid } = G.computeEdgeGeometry(edge, src, tgt, offset);
      const isSelected = state.selected?.kind === 'edge' && state.selected.id === edge.id;

      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('class', `edge-group${isSelected ? ' selected' : ''}`);

      const hit = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      hit.setAttribute('class', 'edge-hit');
      hit.setAttribute('d', d);

      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('class', 'edge-path');
      path.setAttribute('d', d);
      if (edge.dashed) path.setAttribute('stroke-dasharray', '6 4');
      const arrow = edge.arrow || 'end';
      if (arrow === 'end' || arrow === 'both') path.setAttribute('marker-end', 'url(#arrow-end)');
      if (arrow === 'both') path.setAttribute('marker-start', 'url(#arrow-start)');

      hit.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        if (!state.traceActive) selectItem('edge', edge.id, true);
      });
      hit.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        if (state.traceActive) return;
        selectItem('edge', edge.id, true);
        dom.inspEdgeLabel.focus();
        dom.inspEdgeLabel.select();
      });

      g.appendChild(path);
      g.appendChild(hit);
      dom.edgesGroup.appendChild(g);

      if (edge.label && edge.label.trim()) {
        const pill = document.createElement('div');
        pill.className = `edge-label-pill${isSelected ? ' selected' : ''}`;
        pill.style.left = `${mid.x}px`;
        pill.style.top = `${mid.y}px`;
        pill.innerHTML = M.formatRichText(edge.label, true);
        pill.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          if (!state.traceActive) selectItem('edge', edge.id, true);
        });
        pill.addEventListener('dblclick', (e) => {
          e.stopPropagation();
          if (state.traceActive) return;
          selectItem('edge', edge.id, true);
          dom.inspEdgeLabel.focus();
          dom.inspEdgeLabel.select();
        });
        dom.edgeLabelsLayer.appendChild(pill);
      }
    }
  }

  /* Unified Pointer Engine (8-Way Resize + Aspect Lock + Touch Pinch + Tap-to-Connect) */
  let dragOp = null;
  const activePointers = new Map();
  let pinchState = null;
  let lastTap = { id: null, time: 0 };

  function screenToWorld(clientX, clientY) {
    const rect = dom.canvasContainer.getBoundingClientRect();
    return {
      x: (clientX - rect.left - state.pan.x) / state.zoom,
      y: (clientY - rect.top - state.pan.y) / state.zoom
    };
  }

  function createConnection(fromId, fromPort, toId, toPort) {
    if (!fromId || !toId || fromId === toId) return;
    const edge = {
      id: nextId('e'),
      from: fromId,
      to: toId,
      label: '',
      route: 'curved',
      dashed: false,
      arrow: 'end',
      sourcePort: fromPort || 'auto',
      targetPort: toPort || 'auto'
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

    if (state.traceActive) { startTraceFrom(node.id); return; }

    if (state.pendingConnect) {
      if (state.pendingConnect.nodeId !== node.id) {
        createConnection(state.pendingConnect.nodeId, state.pendingConnect.port, node.id, 'auto');
        return;
      }
      clearPendingConnect();
      renderNodes();
      return;
    }

    if (e.pointerType !== 'mouse') {
      const now = Date.now();
      if (lastTap.id === node.id && now - lastTap.time < 320) {
        lastTap = { id: null, time: 0 };
        startInlineEdit(node.id);
        return;
      }
      lastTap = { id: node.id, time: now };
    }

    if (state.editingNodeId && state.editingNodeId !== node.id) finishInlineEdit();
    selectItem('node', node.id, !isMobile());

    dragOp = {
      kind: 'move-node',
      pointerId: e.pointerId,
      node,
      startX: e.clientX,
      startY: e.clientY,
      origX: node.x,
      origY: node.y,
      moved: false
    };
  }

  function startResizing(e, node, dir) {
    dragOp = {
      kind: 'resize-node',
      dir: dir || 'se',
      pointerId: e.pointerId,
      node,
      startX: e.clientX,
      startY: e.clientY,
      origX: node.x,
      origY: node.y,
      origW: node.w,
      origH: node.h,
      moved: false
    };
  }

  function startConnecting(e, fromNodeId, fromPort) {
    if (state.pendingConnect && state.pendingConnect.nodeId !== fromNodeId) {
      createConnection(state.pendingConnect.nodeId, state.pendingConnect.port, fromNodeId, fromPort);
      return;
    }

    document.body.classList.add('connecting');
    const srcNode = state.nodes.find((n) => n.id === fromNodeId);
    const startPt = G.getPortCoords(srcNode, fromPort);
    dragOp = {
      kind: 'connect',
      pointerId: e.pointerId,
      fromNodeId,
      fromPort,
      startPt,
      startX: e.clientX,
      startY: e.clientY,
      dragged: false
    };
    dom.tempEdge.classList.remove('hidden');
    dom.tempEdge.setAttribute('d', `M ${startPt.x} ${startPt.y} L ${startPt.x} ${startPt.y}`);
  }

  function setupPointerListeners() {
    dom.canvasContainer.addEventListener('pointerdown', (e) => {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointers.size === 2) {
        dragOp = null;
        const pts = Array.from(activePointers.values());
        pinchState = {
          dist: Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y),
          midX: (pts[0].x + pts[1].x) / 2,
          midY: (pts[0].y + pts[1].y) / 2,
          zoom: state.zoom,
          panX: state.pan.x,
          panY: state.pan.y
        };
        return;
      }

      if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return;
      if (e.target.closest('.flow-node') || e.target.closest('.edge-label-pill')) return;
      if (state.editingNodeId) finishInlineEdit();
      if (state.pendingConnect) { clearPendingConnect(); renderNodes(); }
      if (!state.traceActive) selectItem(null, null);

      dragOp = {
        kind: 'pan',
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        origPanX: state.pan.x,
        origPanY: state.pan.y
      };
    });

    window.addEventListener('pointermove', (e) => {
      if (activePointers.has(e.pointerId)) {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      if (pinchState && activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const midX = (pts[0].x + pts[1].x) / 2;
        const midY = (pts[0].y + pts[1].y) / 2;
        const rect = dom.canvasContainer.getBoundingClientRect();
        const newZoom = Math.min(2.5, Math.max(0.25, pinchState.zoom * (dist / Math.max(10, pinchState.dist))));
        const relX = pinchState.midX - rect.left;
        const relY = pinchState.midY - rect.top;
        state.zoom = newZoom;
        state.pan.x = (midX - rect.left) - ((relX - pinchState.panX) / pinchState.zoom) * newZoom;
        state.pan.y = (midY - rect.top) - ((relY - pinchState.panY) / pinchState.zoom) * newZoom;
        applyWorldTransform();
        return;
      }

      if (!dragOp || dragOp.pointerId !== e.pointerId) return;

      if (dragOp.kind === 'pan') {
        state.pan.x = dragOp.origPanX + (e.clientX - dragOp.startX);
        state.pan.y = dragOp.origPanY + (e.clientY - dragOp.startY);
        applyWorldTransform();
      } else if (dragOp.kind === 'move-node') {
        const dx = (e.clientX - dragOp.startX) / state.zoom;
        const dy = (e.clientY - dragOp.startY) / state.zoom;
        if (Math.hypot(e.clientX - dragOp.startX, e.clientY - dragOp.startY) > 4) dragOp.moved = true;
        if (!dragOp.moved) return;

        dragOp.node.x = snapVal(dragOp.origX + dx);
        dragOp.node.y = snapVal(dragOp.origY + dy);
        const el = dom.nodesLayer.querySelector(`[data-node-id="${dragOp.node.id}"]`);
        if (el) { el.style.left = `${dragOp.node.x}px`; el.style.top = `${dragOp.node.y}px`; }
        renderEdges();
      } else if (dragOp.kind === 'resize-node') {
        const dx = (e.clientX - dragOp.startX) / state.zoom;
        const dy = (e.clientY - dragOp.startY) / state.zoom;
        dragOp.moved = true;

        const dir = dragOp.dir;
        const minW = dragOp.node.type === 'circle' ? 50 : 60;
        const minH = dragOp.node.type === 'circle' ? 50 : 40;
        let nx = dragOp.origX, ny = dragOp.origY, nw = dragOp.origW, nh = dragOp.origH;

        if (dir.includes('e')) nw = Math.max(minW, snapVal(dragOp.origW + dx));
        if (dir.includes('s')) nh = Math.max(minH, snapVal(dragOp.origH + dy));
        if (dir.includes('w')) {
          nw = Math.max(minW, snapVal(dragOp.origW - dx));
          nx = dragOp.origX + (dragOp.origW - nw);
        }
        if (dir.includes('n')) {
          nh = Math.max(minH, snapVal(dragOp.origH - dy));
          ny = dragOp.origY + (dragOp.origH - nh);
        }

        // Shift key locks aspect ratio on corner drags; circles always stay 1:1
        if (dragOp.node.type === 'circle') {
          const sz = Math.max(minW, (dir === 'n' || dir === 's') ? nh : (dir === 'w' || dir === 'e') ? nw : Math.max(nw, nh));
          if (dir.includes('w')) nx = dragOp.origX + (dragOp.origW - sz);
          if (dir.includes('n')) ny = dragOp.origY + (dragOp.origH - sz);
          nw = sz; nh = sz;
        } else if (e.shiftKey && dir.length === 2) {
          const ratio = dragOp.origW / dragOp.origH;
          nh = Math.max(minH, snapVal(nw / ratio));
          if (dir.includes('n')) ny = dragOp.origY + (dragOp.origH - nh);
        }

        dragOp.node.x = nx; dragOp.node.y = ny;
        dragOp.node.w = nw; dragOp.node.h = nh;

        // Live sync W/H inputs in inspector
        if (state.selected?.kind === 'node' && state.selected.id === dragOp.node.id) {
          dom.inspNodeW.value = nw;
          dom.inspNodeH.value = nh;
        }
        renderNodes();
        renderEdges();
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

      if (dragOp.kind === 'move-node') {
        if (dragOp.moved) pushHistory();
        else if (isMobile()) syncInspector();
      } else if (dragOp.kind === 'resize-node') {
        if (dragOp.moved) pushHistory();
      } else if (dragOp.kind === 'connect') {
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
          if (targetNodeEl) {
            const toId = targetNodeEl.dataset.nodeId;
            if (toId && toId !== dragOp.fromNodeId) {
              createConnection(dragOp.fromNodeId, dragOp.fromPort, toId, targetPortEl ? targetPortEl.dataset.port : 'auto');
            }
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
      const oldZ = state.zoom;
      const newZ = Math.min(2.5, Math.max(0.25, oldZ * (e.deltaY < 0 ? 1.1 : 0.9)));
      state.pan.x = mx - ((mx - state.pan.x) / oldZ) * newZ;
      state.pan.y = my - ((my - state.pan.y) / oldZ) * newZ;
      state.zoom = newZ;
      applyWorldTransform();
    }, { passive: false });

    dom.canvasContainer.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
    dom.canvasContainer.addEventListener('drop', (e) => {
      e.preventDefault();
      const shapeType = e.dataTransfer.getData('text/mermaid-shape');
      const def = C.SHAPE_DEFS.find((s) => s.type === shapeType);
      if (!def) return;
      const pt = screenToWorld(e.clientX, e.clientY);
      addNode(def, snapVal(pt.x - def.defaultW / 2), snapVal(pt.y - def.defaultH / 2));
    });
  }

  /* Auto-Fit Shape Size to Text & Size Presets */
  function fitNodeToText(node) {
    const probe = document.createElement('div');
    probe.style.cssText = `
      position: fixed; left: -99999px; top: 0; visibility: hidden;
      font-family: var(--font-sans); font-size: ${node.fontSize || 13}px;
      line-height: 1.3; text-align: center; max-width: 340px; white-space: pre-wrap; word-break: break-word;
    `;
    probe.innerHTML = M.formatRichText(node.text || 'Text', node.autoMath !== false);
    document.body.appendChild(probe);
    const rect = probe.getBoundingClientRect();
    probe.remove();

    let w = Math.ceil(rect.width) + 34;
    let h = Math.ceil(rect.height) + 24;

    if (node.type === 'diamond') { w = Math.ceil(w * 1.42) + 24; h = Math.ceil(h * 1.6) + 22; }
    else if (node.type === 'parallelogram') { w += 34; }
    else if (node.type === 'subprocess') { w += 26; }
    else if (node.type === 'cylinder') { h += 24; }
    else if (node.type === 'circle') { const d = Math.max(w, h) + 14; w = d; h = d; }

    const cx = node.x + node.w / 2, cy = node.y + node.h / 2;
    node.w = Math.max(60, snapVal(w));
    node.h = Math.max(44, snapVal(h));
    node.x = snapVal(cx - node.w / 2);
    node.y = snapVal(cy - node.h / 2);
    pushHistory();
    renderAll();
    syncInspector();
    showToast('Fitted to text');
  }

  function applySizePreset(node, preset) {
    const def = C.SHAPE_DEFS.find((s) => s.type === node.type) || C.SHAPE_DEFS[1];
    const mult = preset === 'compact' ? 0.78 : preset === 'large' ? 1.35 : 1;
    const cx = node.x + node.w / 2, cy = node.y + node.h / 2;
    node.w = Math.max(60, snapVal(def.defaultW * mult));
    node.h = Math.max(44, snapVal(def.defaultH * mult));
    if (node.type === 'circle') { const d = Math.max(node.w, node.h); node.w = d; node.h = d; }
    node.x = snapVal(cx - node.w / 2);
    node.y = snapVal(cy - node.h / 2);
    pushHistory();
    renderAll();
    syncInspector();
  }

  /* Selection, Inspector & Drawers */
  function addNode(def, x, y) {
    const node = {
      id: nextId('n'),
      type: def.type,
      x, y,
      w: def.defaultW,
      h: def.defaultH,
      text: def.defaultText,
      fill: def.defaultFill,
      dashed: false,
      fontSize: 13,
      autoMath: true
    };
    state.nodes.push(node);
    pushHistory();
    selectItem('node', node.id, !isMobile());
    if (isMobile()) closeSidebar();
  }

  function startInlineEdit(nodeId) {
    state.editingNodeId = nodeId;
    selectItem('node', nodeId, !isMobile());
    renderNodes();
  }

  function finishInlineEdit() {
    if (!state.editingNodeId) return;
    state.editingNodeId = null;
    pushHistory();
    renderNodes();
  }

  function selectItem(kind, id, openInspectorNow = true) {
    state.selected = kind && id ? { kind, id } : null;
    renderNodes();
    renderEdges();
    if (openInspectorNow || !state.selected) syncInspector();
    else updateMobileEditBtn();
  }

  function updateMobileEditBtn() {
    dom.btnMobileEdit.classList.toggle('hidden', !state.selected);
  }

  function syncInspector() {
    updateMobileEditBtn();
    dom.inspNode.classList.add('hidden');
    dom.inspEdge.classList.add('hidden');

    if (!state.selected) {
      dom.inspector.classList.add('hidden');
      syncBackdrop();
      return;
    }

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
    }
    syncBackdrop();
  }

  function openSidebar() {
    dom.sidebar.classList.remove('hidden');
    if (isMobile()) dom.inspector.classList.add('hidden');
    syncBackdrop();
  }

  function closeSidebar() {
    dom.sidebar.classList.add('hidden');
    syncBackdrop();
  }

  function syncBackdrop() {
    const mobileOverlayOpen = isMobile() && (!dom.sidebar.classList.contains('hidden') || !dom.inspector.classList.contains('hidden'));
    dom.backdrop.classList.toggle('open', mobileOverlayOpen);
  }

  function insertIntoField(el, snippet) {
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    el.value = el.value.slice(0, start) + snippet + el.value.slice(end);
    const cursor = snippet.endsWith('()') ? start + snippet.length - 1 : start + snippet.length;
    el.focus();
    el.setSelectionRange(cursor, cursor);
    el.dispatchEvent(new Event('input'));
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
    state.selected = null;
    state.editingNodeId = null;
    pushHistory();
    renderAll();
    syncInspector();
  }

  function duplicateSelectedNode() {
    if (state.selected?.kind !== 'node') return;
    const orig = state.nodes.find((n) => n.id === state.selected.id);
    if (!orig) return;
    const copy = { ...deepClone(orig), id: nextId('n'), x: orig.x + 28, y: orig.y + 28 };
    state.nodes.push(copy);
    pushHistory();
    selectItem('node', copy.id, !isMobile());
    showToast('Duplicated');
  }

  /* Auto-Layout, Fit & Run/Stop Trace */
  function autoLayout() {
    if (!state.nodes.length) return;
    const incoming = new Set(state.edges.map((e) => e.to));
    const roots = state.nodes.filter((n) => !incoming.has(n.id));
    const queue = (roots.length ? roots : [state.nodes[0]]).map((n) => ({ id: n.id, level: 0 }));
    const levelMap = {}, visited = new Set();

    while (queue.length) {
      const { id, level } = queue.shift();
      if (visited.has(id)) continue;
      visited.add(id);
      levelMap[id] = level;
      state.edges.filter((e) => e.from === id).forEach((e) => {
        if (!visited.has(e.to)) queue.push({ id: e.to, level: level + 1 });
      });
    }
    state.nodes.forEach((n) => { if (levelMap[n.id] === undefined) levelMap[n.id] = 0; });

    const byLevel = {};
    state.nodes.forEach((n) => { (byLevel[levelMap[n.id]] = byLevel[levelMap[n.id]] || []).push(n); });

    let curY = 40;
    Object.keys(byLevel).map(Number).sort((a, b) => a - b).forEach((lv) => {
      const row = byLevel[lv];
      const totalW = row.reduce((s, n) => s + n.w, 0) + (row.length - 1) * 48;
      let curX = 360 - totalW / 2, maxH = 0;
      row.forEach((n) => {
        n.x = snapVal(curX);
        n.y = snapVal(curY);
        curX += n.w + 48;
        maxH = Math.max(maxH, n.h);
      });
      curY += maxH + 68;
    });

    state.edges.forEach((e) => { e.sourcePort = 'auto'; e.targetPort = 'auto'; });
    pushHistory();
    renderAll();
    fitToView();
    showToast('Auto-arranged');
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
    const z = Math.min(1.15, Math.max(0.35, Math.min(rect.width / bw, rect.height / bh)));
    state.zoom = z;
    state.pan.x = (rect.width - (maxX - minX) * z) / 2 - minX * z;
    state.pan.y = (rect.height - (maxY - minY) * z) / 2 - minY * z;
    applyWorldTransform();
  }

  function startTrace() {
    if (!state.nodes.length) { showToast('Add a shape first'); return; }
    const selectedNodeId = state.selected?.kind === 'node' ? state.selected.id : null;
    finishInlineEdit();
    clearPendingConnect();
    selectItem(null, null);

    state.traceActive = true;
    dom.btnTrace.classList.remove('btn-butter');
    dom.btnTrace.classList.add('btn-tracing');
    dom.iconTracePlay.classList.add('hidden');
    dom.iconTraceStop.classList.remove('hidden');
    dom.traceBtnLabel.textContent = 'Stop';
    dom.btnTrace.title = 'Stop Trace Walkthrough';
    dom.traceBar.classList.remove('hidden');

    const incoming = new Set(state.edges.map((e) => e.to));
    const startNode = (selectedNodeId && state.nodes.find((n) => n.id === selectedNodeId))
      || state.nodes.find((n) => !incoming.has(n.id))
      || state.nodes[0];
    startTraceFrom(startNode.id);
  }

  function stopTrace() {
    if (!state.traceActive) return;
    state.traceActive = false;
    state.traceHistory = [];
    dom.btnTrace.classList.add('btn-butter');
    dom.btnTrace.classList.remove('btn-tracing');
    dom.iconTracePlay.classList.remove('hidden');
    dom.iconTraceStop.classList.add('hidden');
    dom.traceBtnLabel.textContent = 'Trace';
    dom.btnTrace.title = 'Step through your flowchart';
    dom.traceBar.classList.add('hidden');
    dom.nodesLayer.querySelectorAll('.flow-node').forEach((el) => el.classList.remove('trace-active', 'trace-dimmed'));
  }

  function startTraceFrom(nodeId) { state.traceHistory = [nodeId]; renderTraceStep(); }

  function renderTraceStep() {
    if (!state.traceHistory.length) return;
    const currId = state.traceHistory[state.traceHistory.length - 1];
    const node = state.nodes.find((n) => n.id === currId);
    if (!node) return;
    const outgoing = state.edges.filter((e) => e.from === currId);

    dom.traceCrumbs.textContent = state.traceHistory
      .map((id) => (state.nodes.find((n) => n.id === id)?.text || id).replace(/\n/g, ' ').slice(0, 20))
      .join(' → ');
    dom.traceCurrent.innerHTML = M.formatRichText(node.text, node.autoMath !== false);
    dom.traceOptions.innerHTML = '';

    if (outgoing.length) {
      dom.traceStepType.textContent = outgoing.length > 1 ? 'Choose Branch' : 'Next Step';
      outgoing.forEach((edge) => {
        const target = state.nodes.find((n) => n.id === edge.to);
        const btn = document.createElement('button');
        btn.className = 'btn btn-butter btn-sm';
        btn.innerHTML = edge.label ? M.formatRichText(edge.label, true) : `→ ${M.escapeHtml((target?.text || 'Next').replace(/\n/g, ' ').slice(0, 20))}`;
        btn.addEventListener('click', () => { state.traceHistory.push(edge.to); renderTraceStep(); });
        dom.traceOptions.appendChild(btn);
      });
    } else {
      dom.traceStepType.textContent = 'Endpoint';
      const copyBtn = document.createElement('button');
      copyBtn.className = 'btn btn-accent btn-sm btn-mono';
      copyBtn.textContent = 'Copy Text';
      copyBtn.addEventListener('click', () => { navigator.clipboard?.writeText(node.text); showToast('Copied'); });
      dom.traceOptions.appendChild(copyBtn);
    }
    applyTraceHighlights();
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

  /* Persistence */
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
    const record = { id: state.currentId, title, nodes: deepClone(state.nodes), edges: deepClone(state.edges), date: now };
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
        loadDiagram(item.id, item.title, item.nodes, item.edges);
        if (isMobile()) closeSidebar();
      });
      dom.savedList.appendChild(card);
    });
  }

  function loadDiagram(id, title, nodes, edges) {
    state.currentId = id;
    state.title = title;
    dom.titleInput.value = title;
    syncTitleWidth();
    state.nodes = deepClone(nodes);
    state.edges = deepClone(edges);
    state.selected = null;
    state.editingNodeId = null;
    clearPendingConnect();
    stopTrace();
    state.history = [JSON.stringify({ nodes: state.nodes, edges: state.edges })];
    state.historyIndex = 0;
    updateHistoryButtons();
    renderAll();
    syncInspector();
    requestAnimationFrame(fitToView);
    renderSavedList();
    markUnsaved(false);
  }

  /* Shape Palette, Hover Tooltip, Pure Swatches & Visual Syntax Guide */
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
    dom.shapePalette.innerHTML = '';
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
      dom.shapePalette.appendChild(card);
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
      shapePalette: $('shape-palette'),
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
      traceBar: $('trace-bar'),
      traceCrumbs: $('trace-breadcrumbs'),
      traceStepType: $('trace-step-type'),
      traceCurrent: $('trace-current-label'),
      traceOptions: $('trace-options'),
      inspector: $('right-inspector'),
      inspTitle: $('inspector-title'),
      inspNode: $('insp-node'),
      inspEdge: $('insp-edge'),
      inspNodeText: $('insp-node-text'),
      inspAutoMath: $('insp-auto-math'),
      inspNodeShape: $('insp-node-shape'),
      inspNodeW: $('insp-node-w'),
      inspNodeH: $('insp-node-h'),
      inspCustomColor: $('insp-custom-color'),
      inspColorHex: $('insp-color-hex'),
      colorSwatches: $('insp-color-swatches'),
      inspEdgeLabel: $('insp-edge-label'),
      inspEdgeArrow: $('insp-edge-arrow'),
      inspEdgeSPort: $('insp-edge-sport'),
      inspEdgeTPort: $('insp-edge-tport')
    });

    // Math Symbol Grid (6x3) & Interactive Syntax Tables
    const nBar = $('insp-math-bar');
    C.MATH_SNIPPETS.forEach((sn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'math-sym-btn';
      b.textContent = sn.label;
      b.title = `Insert ${sn.insert}`;
      b.addEventListener('click', () => insertIntoField(dom.inspNodeText, sn.insert));
      nBar.appendChild(b);
    });

    const eBar = $('insp-edge-math-bar');
    C.EDGE_MATH_SNIPPETS.forEach((sn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-sm btn-mono';
      b.textContent = sn;
      b.addEventListener('click', () => insertIntoField(dom.inspEdgeLabel, sn));
      eBar.appendChild(b);
    });

    renderSyntaxTable($('node-syntax-table'), C.SYNTAX_EXAMPLES, dom.inspNodeText);
    renderSyntaxTable($('edge-syntax-table'), C.EDGE_SYNTAX_EXAMPLES, dom.inspEdgeLabel);

    [['btn-toggle-node-math', 'node-math-drawer', 'node-math-chev'],
     ['btn-toggle-edge-math', 'edge-math-drawer', 'edge-math-chev']].forEach(([btnId, drId, chId]) => {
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
    $('btn-toggle-sidebar').addEventListener('click', () => {
      dom.sidebar.classList.contains('hidden') ? openSidebar() : closeSidebar();
    });
    $('btn-mobile-add').addEventListener('click', () => { $('tab-shapes').click(); openSidebar(); });
    dom.btnMobileEdit.addEventListener('click', () => { if (state.selected) syncInspector(); });
    $('btn-close-inspector').addEventListener('click', () => { dom.inspector.classList.add('hidden'); syncBackdrop(); });
    dom.backdrop.addEventListener('click', () => { closeSidebar(); dom.inspector.classList.add('hidden'); syncBackdrop(); });

    dom.btnUndo.addEventListener('click', undo);
    dom.btnRedo.addEventListener('click', redo);
    dom.btnTheme.addEventListener('click', () => applyTheme(!G.isDarkMode()));
    dom.btnTrace.addEventListener('click', () => (state.traceActive ? stopTrace() : startTrace()));
    $('btn-save').addEventListener('click', saveDiagram);
    $('btn-cancel-connect').addEventListener('click', () => { clearPendingConnect(); renderNodes(); });

    const closeDropdowns = () => {
      dom.exportDropdown.classList.add('hidden');
      dom.moreDropdown.classList.add('hidden');
      dom.helpPopover.classList.add('hidden');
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

    // More Menu Actions
    $('menu-layout').addEventListener('click', autoLayout);
    $('menu-grid').addEventListener('click', () => {
      state.snapToGrid = !state.snapToGrid;
      dom.menuGridLabel.textContent = state.snapToGrid ? 'On' : 'Off';
      showToast(`Grid Snap: ${state.snapToGrid ? 'On' : 'Off'}`);
    });
    $('menu-new').addEventListener('click', () => {
      loadDiagram(null, 'Untitled Diagram', [
        { id: nextId('n'), type: 'stadium', x: 260, y: 80, w: 164, h: 50, text: 'Start', fill: '#EDE9FE', dashed: false, fontSize: 13, autoMath: true }
      ], []);
    });
    $('menu-example').addEventListener('click', () => {
      loadDiagram(null, C.SIMPLE_EXAMPLE.title, C.SIMPLE_EXAMPLE.nodes, C.SIMPLE_EXAMPLE.edges);
    });
    $('btn-new-blank').addEventListener('click', () => { $('menu-new').click(); if (isMobile()) closeSidebar(); });
    $('btn-load-example').addEventListener('click', () => { $('menu-example').click(); if (isMobile()) closeSidebar(); });

    dom.btnInstall.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      dom.btnInstall.classList.add('hidden');
    });

    // Export / Import
    $('exp-png').addEventListener('click', () => { finishInlineEdit(); selectItem(null, null); X.exportPng(state, showToast); });
    $('exp-svg').addEventListener('click', () => X.exportSvg(state, showToast));
    $('exp-mmd').addEventListener('click', () => X.exportMmd(state, showToast));
    $('exp-json').addEventListener('click', () => X.exportJson(state, showToast));
    $('imp-json-input').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (Array.isArray(parsed.nodes) && Array.isArray(parsed.edges)) {
            loadDiagram(null, parsed.title || file.name.replace(/\.json$/i, ''), parsed.nodes, parsed.edges);
            showToast('Project imported');
          }
        } catch { showToast('Invalid JSON file'); }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    // Trace controls
    $('btn-trace-close').addEventListener('click', stopTrace);
    $('btn-trace-back').addEventListener('click', () => { if (state.traceHistory.length > 1) { state.traceHistory.pop(); renderTraceStep(); } });
    $('btn-trace-restart').addEventListener('click', () => { if (state.traceHistory.length) startTraceFrom(state.traceHistory[0]); });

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

    // Numeric W / H + Presets + Auto-Fit Text
    const applyDimInput = () => {
      const n = state.nodes.find((x) => x.id === state.selected?.id);
      if (!n) return;
      const w = Math.max(50, Math.min(900, Number(dom.inspNodeW.value) || n.w));
      const h = Math.max(40, Math.min(700, Number(dom.inspNodeH.value) || n.h));
      n.w = w; n.h = h;
      if (n.type === 'circle') { const s = Math.max(w, h); n.w = s; n.h = s; dom.inspNodeW.value = s; dom.inspNodeH.value = s; }
      markUnsaved(true);
      renderAll();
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
      renderSwatches();
      renderNodes();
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
        if (!e) return; e.label = btn.dataset.quickedge; dom.inspEdgeLabel.value = e.label; pushHistory(); renderEdges();
      });
    });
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
      syncTitleWidth();
      markUnsaved(true);
    });

    // Keyboard shortcuts (including Alt + Arrow keys to resize selected shape)
    window.addEventListener('keydown', (e) => {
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
        pushHistory();
        renderAll();
        syncInspector();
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
    loadSavedList();
    loadDiagram(null, C.SIMPLE_EXAMPLE.title, C.SIMPLE_EXAMPLE.nodes, C.SIMPLE_EXAMPLE.edges);
  });
})();