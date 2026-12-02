window.MermaidApp = window.MermaidApp || {};

(function () {
  function isDarkMode() {
    return document.documentElement.classList.contains('dark');
  }

  function hexLuminance(hex) {
    const clean = String(hex || '#FFFFFF').replace('#', '');
    if (clean.length !== 6) return 200;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return 0.299 * r + 0.587 * g + 0.114 * b;
  }

  function resolveNodeVisuals(rawFill) {
    const dark = isDarkMode();
    const swatches = window.MermaidApp.CONSTANTS.COLOR_SWATCHES;
    const upper = String(rawFill || '#FFFFFF').toUpperCase();
    let fill = rawFill || '#FFFFFF';
    const sw = swatches.find((s) => s.light.toUpperCase() === upper || s.dark.toUpperCase() === upper);
    if (sw) fill = dark ? sw.dark : sw.light;
    const lum = hexLuminance(fill);
    return {
      fill,
      text: lum < 135 ? '#EAEAEA' : '#222222',
      stroke: dark ? '#A3A3A3' : '#262626'
    };
  }

  function getThemeTokens() {
    const cs = getComputedStyle(document.documentElement);
    return {
      canvasBg: cs.getPropertyValue('--bg-canvas').trim() || '#FAF8F3',
      ink: cs.getPropertyValue('--ink').trim() || '#222222',
      border: cs.getPropertyValue('--border').trim() || '#262626',
      pillBg: cs.getPropertyValue('--pill-bg').trim() || '#FAF8F3',
      panelBg: cs.getPropertyValue('--bg-panel').trim() || '#F2EFE7',
      edgeYes: cs.getPropertyValue('--edge-yes').trim() || '#15803D',
      edgeNo: cs.getPropertyValue('--edge-no').trim() || '#B91C1C',
      edgeFallback: cs.getPropertyValue('--edge-fallback').trim() || '#B45309',
      edgeDep: cs.getPropertyValue('--edge-dep').trim() || '#0F766E'
    };
  }

  function resolveEdgeVisuals(edge, theme) {
    const t = theme || getThemeTokens();
    const kind = edge.kind || 'flow';
    if (kind === 'yes') {
      return { color: t.edgeYes, dash: edge.dashed ? '6 4' : '', markerEnd: 'arrow-yes', markerStart: edge.arrow === 'both' ? 'arrow-yes-start' : '' };
    }
    if (kind === 'no') {
      return { color: t.edgeNo, dash: edge.dashed === false ? '' : '6 4', markerEnd: 'arrow-no', markerStart: edge.arrow === 'both' ? 'arrow-no-start' : '' };
    }
    if (kind === 'fallback') {
      return { color: t.edgeFallback, dash: '8 4 2 4', markerEnd: 'arrow-fallback', markerStart: edge.arrow === 'both' ? 'arrow-fallback-start' : '' };
    }
    if (kind === 'dependency') {
      return { color: t.edgeDep, dash: edge.dashed ? '4 4' : '', markerEnd: 'arrow-dep', markerStart: 'marker-dep-diamond' };
    }
    return { color: t.ink, dash: edge.dashed ? '6 4' : '', markerEnd: 'arrow-end', markerStart: edge.arrow === 'both' ? 'arrow-start' : '' };
  }

  function buildShapeSvg(type, w, h, fill, dashed, strokeColor = '#262626') {
    const dash = dashed ? 'stroke-dasharray="5 4"' : '';
    const common = `fill="${fill}" stroke="${strokeColor}" stroke-width="1.6" ${dash} vector-effect="non-scaling-stroke"`;
    let inner = '';

    if (type === 'stadium') {
      const r = Math.min(w, h) / 2;
      inner = `<rect x="1.5" y="1.5" width="${w - 3}" height="${h - 3}" rx="${r}" ry="${r}" ${common} />`;
    } else if (type === 'diamond') {
      inner = `<polygon points="${w / 2},2 ${w - 2},${h / 2} ${w / 2},${h - 2} 2,${h / 2}" ${common} />`;
    } else if (type === 'parallelogram') {
      const sk = Math.min(22, w * 0.14);
      inner = `<polygon points="${sk},2 ${w - 2},2 ${w - sk},${h - 2} 2,${h - 2}" ${common} />`;
    } else if (type === 'subprocess') {
      inner = `
        <rect x="1.5" y="1.5" width="${w - 3}" height="${h - 3}" rx="3" ${common} />
        <line x1="12" y1="1.5" x2="12" y2="${h - 1.5}" stroke="${strokeColor}" stroke-width="1.4" />
        <line x1="${w - 12}" y1="1.5" x2="${w - 12}" y2="${h - 1.5}" stroke="${strokeColor}" stroke-width="1.4" />`;
    } else if (type === 'cylinder') {
      const ry = Math.min(11, h * 0.16);
      inner = `
        <path d="M 2 ${ry + 2} A ${(w - 4) / 2} ${ry} 0 0 1 ${w - 2} ${ry + 2} L ${w - 2} ${h - ry - 2} A ${(w - 4) / 2} ${ry} 0 0 1 2 ${h - ry - 2} Z" ${common} />
        <ellipse cx="${w / 2}" cy="${ry + 2}" rx="${(w - 4) / 2}" ry="${ry}" fill="${fill}" stroke="${strokeColor}" stroke-width="1.5" />`;
    } else if (type === 'circle') {
      inner = `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2 - 2}" ry="${h / 2 - 2}" ${common} />`;
    } else if (type === 'formula') {
      const barW = Math.min(9, w * 0.08);
      inner = `
        <rect x="1.5" y="1.5" width="${w - 3}" height="${h - 3}" rx="5" ${common} />
        <path d="M ${1.5 + barW} 1.5 L 5.5 1.5 Q 1.5 1.5 1.5 5.5 L 1.5 ${h - 5.5} Q 1.5 ${h - 1.5} 5.5 ${h - 1.5} L ${1.5 + barW} ${h - 1.5} Z" fill="${strokeColor}" opacity="0.22" />
        <line x1="${1.5 + barW}" y1="1.5" x2="${1.5 + barW}" y2="${h - 1.5}" stroke="${strokeColor}" stroke-width="1.3" />`;
    } else if (type === 'gate_and') {
      const cut = Math.min(20, w * 0.16);
      inner = `<polygon points="${cut},2 ${w - cut},2 ${w - 2},${h / 2} ${w - cut},${h - 2} ${cut},${h - 2} 2,${h / 2}" ${common} />`;
    } else if (type === 'gate_or') {
      const cx = Math.min(16, w * 0.16);
      const cy = Math.min(16, h * 0.28);
      inner = `<polygon points="${cx},2 ${w - cx},2 ${w - 2},${cy} ${w - 2},${h - cy} ${w - cx},${h - 2} ${cx},${h - 2} 2,${h - cy} 2,${cy}" ${common} />`;
    } else if (type === 'note') {
      const fold = Math.min(16, w * 0.15, h * 0.3);
      inner = `
        <polygon points="1.5,1.5 ${w - fold - 1.5},1.5 ${w - 1.5},${fold + 1.5} ${w - 1.5},${h - 1.5} 1.5,${h - 1.5}" ${common} />
        <polyline points="${w - fold - 1.5},1.5 ${w - fold - 1.5},${fold + 1.5} ${w - 1.5},${fold + 1.5}" fill="none" stroke="${strokeColor}" stroke-width="1.4" stroke-linejoin="round" />`;
    } else {
      inner = `<rect x="1.5" y="1.5" width="${w - 3}" height="${h - 3}" rx="3" ${common} />`;
    }
    return `<svg class="shape-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${inner}</svg>`;
  }

  function getPortCoords(node, port) {
    const sk = node.type === 'parallelogram' ? Math.min(22, node.w * 0.14) / 2 : 0;
    switch (port) {
      case 'top':    return { x: node.x + node.w / 2, y: node.y };
      case 'bottom': return { x: node.x + node.w / 2, y: node.y + node.h };
      case 'left':   return { x: node.x + sk, y: node.y + node.h / 2 };
      case 'right':  return { x: node.x + node.w - sk, y: node.y + node.h / 2 };
      default:       return { x: node.x + node.w / 2, y: node.y + node.h / 2 };
    }
  }

  function resolveEdgePorts(edge, src, tgt) {
    const dx = (tgt.x + tgt.w / 2) - (src.x + src.w / 2);
    const dy = (tgt.y + tgt.h / 2) - (src.y + src.h / 2);
    let sp = edge.sourcePort || 'auto';
    let tp = edge.targetPort || 'auto';
    if (sp === 'auto') sp = Math.abs(dy) >= Math.abs(dx) ? (dy >= 0 ? 'bottom' : 'top') : (dx >= 0 ? 'right' : 'left');
    if (tp === 'auto') tp = Math.abs(dy) >= Math.abs(dx) ? (dy >= 0 ? 'top' : 'bottom') : (dx >= 0 ? 'left' : 'right');
    return { sp, tp };
  }

  function portVector(port) {
    if (port === 'top') return { x: 0, y: -1 };
    if (port === 'bottom') return { x: 0, y: 1 };
    if (port === 'left') return { x: -1, y: 0 };
    return { x: 1, y: 0 };
  }

  function computeEdgeGeometry(edge, src, tgt, siblingOffset = 0) {
    const { sp, tp } = resolveEdgePorts(edge, src, tgt);
    const p1 = getPortCoords(src, sp);
    const p2 = getPortCoords(tgt, tp);
    const v1 = portVector(sp);
    const v2 = portVector(tp);

    if (siblingOffset !== 0) {
      const perpX = -v1.y * siblingOffset * 14;
      const perpY = v1.x * siblingOffset * 14;
      p1.x += perpX; p1.y += perpY;
      p2.x += perpX; p2.y += perpY;
    }

    const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const route = edge.route || 'curved';

    if (route === 'straight') {
      const ang = Math.atan2(p2.y - p1.y, p2.x - p1.x);
      return {
        kind: 'polyline', pts: [p1, p2],
        d: `M ${p1.x} ${p1.y} L ${p2.x} ${p2.y}`,
        mid: { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 },
        endAngle: ang, startAngle: ang + Math.PI
      };
    }

    if (route === 'elbow') {
      const pad = 24;
      const m1x = p1.x + v1.x * pad, m1y = p1.y + v1.y * pad;
      const m2x = p2.x + v2.x * pad, m2y = p2.y + v2.y * pad;
      let pts;
      if ((sp === 'bottom' || sp === 'top') && (tp === 'top' || tp === 'bottom')) {
        const midY = (m1y + m2y) / 2;
        pts = [p1, { x: p1.x, y: midY }, { x: p2.x, y: midY }, p2];
      } else if ((sp === 'left' || sp === 'right') && (tp === 'left' || tp === 'right')) {
        const midX = (m1x + m2x) / 2;
        pts = [p1, { x: midX, y: p1.y }, { x: midX, y: p2.y }, p2];
      } else if (sp === 'left' || sp === 'right') {
        pts = [p1, { x: p2.x, y: p1.y }, p2];
      } else {
        pts = [p1, { x: p1.x, y: p2.y }, p2];
      }
      const d = pts.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`).join(' ');
      const midIdx = Math.floor(pts.length / 2);
      const last = pts[pts.length - 1], prev = pts[pts.length - 2];
      const first = pts[0], next = pts[1];
      return {
        kind: 'polyline', pts, d,
        mid: { x: (pts[midIdx - 1].x + pts[midIdx].x) / 2, y: (pts[midIdx - 1].y + pts[midIdx].y) / 2 },
        endAngle: Math.atan2(last.y - prev.y, last.x - prev.x),
        startAngle: Math.atan2(first.y - next.y, first.x - next.x)
      };
    }

    const handle = Math.min(130, Math.max(36, dist * 0.42));
    const c1 = { x: p1.x + v1.x * handle, y: p1.y + v1.y * handle };
    const c2 = { x: p2.x + v2.x * handle, y: p2.y + v2.y * handle };
    const mx = 0.125 * p1.x + 0.375 * c1.x + 0.375 * c2.x + 0.125 * p2.x;
    const my = 0.125 * p1.y + 0.375 * c1.y + 0.375 * c2.y + 0.125 * p2.y;
    return {
      kind: 'bezier', p1, c1, c2, p2,
      d: `M ${p1.x} ${p1.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${p2.x} ${p2.y}`,
      mid: { x: mx, y: my },
      endAngle: Math.atan2(p2.y - c2.y, p2.x - c2.x),
      startAngle: Math.atan2(p1.y - c1.y, p1.x - c1.x)
    };
  }

  window.MermaidApp.Geometry = {
    isDarkMode,
    hexLuminance,
    resolveNodeVisuals,
    getThemeTokens,
    resolveEdgeVisuals,
    buildShapeSvg,
    getPortCoords,
    portVector,
    computeEdgeGeometry
  };
})();