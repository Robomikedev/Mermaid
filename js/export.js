window.MermaidApp = window.MermaidApp || {};

(function () {
  function slugify(s) {
    return (s || 'mermaid').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'mermaid';
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function drawRoundedRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function drawBadgeCanvas(ctx, text, cx, cy, bg, stroke, color) {
    ctx.save();
    ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
    const tw = ctx.measureText(text).width;
    const bw = tw + 10, bh = 15;
    drawRoundedRectPath(ctx, cx - bw / 2, cy - bh / 2, bw, bh, 3);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, cy + 0.5);
    ctx.restore();
  }

  function drawShapeCanvas(ctx, node, vis, theme) {
    const { x, y, w, h, type, dashed } = node;
    ctx.save();
    ctx.fillStyle = vis.fill;
    ctx.strokeStyle = vis.stroke;
    ctx.lineWidth = 1.6;
    ctx.lineJoin = 'round';
    ctx.setLineDash(dashed ? [5, 4] : []);

    if (type === 'stadium') {
      drawRoundedRectPath(ctx, x + 1, y + 1, w - 2, h - 2, Math.min(w, h) / 2);
      ctx.fill(); ctx.stroke();
    } else if (type === 'diamond') {
      ctx.beginPath();
      ctx.moveTo(x + w / 2, y + 1.5);
      ctx.lineTo(x + w - 1.5, y + h / 2);
      ctx.lineTo(x + w / 2, y + h - 1.5);
      ctx.lineTo(x + 1.5, y + h / 2);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    } else if (type === 'parallelogram') {
      const sk = Math.min(22, w * 0.14);
      ctx.beginPath();
      ctx.moveTo(x + sk, y + 1.5);
      ctx.lineTo(x + w - 1.5, y + 1.5);
      ctx.lineTo(x + w - sk, y + h - 1.5);
      ctx.lineTo(x + 1.5, y + h - 1.5);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    } else if (type === 'subprocess') {
      drawRoundedRectPath(ctx, x + 1, y + 1, w - 2, h - 2, 3);
      ctx.fill(); ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(x + 12, y + 1); ctx.lineTo(x + 12, y + h - 1);
      ctx.moveTo(x + w - 12, y + 1); ctx.lineTo(x + w - 12, y + h - 1);
      ctx.stroke();
    } else if (type === 'cylinder') {
      const rx = (w - 4) / 2;
      const ry = Math.min(11, h * 0.16);
      const cx = x + w / 2;
      ctx.beginPath();
      ctx.ellipse(cx, y + ry + 2, rx, ry, 0, Math.PI, 0, false);
      ctx.lineTo(x + w - 2, y + h - ry - 2);
      ctx.ellipse(cx, y + h - ry - 2, rx, ry, 0, 0, Math.PI, false);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, y + ry + 2, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    } else if (type === 'circle') {
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y + h / 2, w / 2 - 1.5, h / 2 - 1.5, 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    } else if (type === 'formula') {
      const barW = Math.min(9, w * 0.08);
      drawRoundedRectPath(ctx, x + 1.5, y + 1.5, w - 3, h - 3, 5);
      ctx.fill(); ctx.stroke();
      ctx.setLineDash([]);
      ctx.save();
      ctx.beginPath();
      drawRoundedRectPath(ctx, x + 1.5, y + 1.5, w - 3, h - 3, 5);
      ctx.clip();
      ctx.fillStyle = vis.stroke;
      ctx.globalAlpha = 0.2;
      ctx.fillRect(x + 1.5, y + 1.5, barW, h - 3);
      ctx.restore();
      ctx.beginPath();
      ctx.moveTo(x + 1.5 + barW, y + 1.5);
      ctx.lineTo(x + 1.5 + barW, y + h - 1.5);
      ctx.stroke();
      drawBadgeCanvas(ctx, 'f(x)', x + w - 20, y + 2, theme.pillBg, vis.stroke, theme.ink);
    } else if (type === 'gate_and') {
      const cut = Math.min(20, w * 0.16);
      ctx.beginPath();
      ctx.moveTo(x + cut, y + 2);
      ctx.lineTo(x + w - cut, y + 2);
      ctx.lineTo(x + w - 2, y + h / 2);
      ctx.lineTo(x + w - cut, y + h - 2);
      ctx.lineTo(x + cut, y + h - 2);
      ctx.lineTo(x + 2, y + h / 2);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      drawBadgeCanvas(ctx, 'AND', x + w / 2, y + 2, theme.pillBg, vis.stroke, theme.ink);
    } else if (type === 'gate_or') {
      const cx = Math.min(16, w * 0.16);
      const cy = Math.min(16, h * 0.28);
      ctx.beginPath();
      ctx.moveTo(x + cx, y + 2);
      ctx.lineTo(x + w - cx, y + 2);
      ctx.lineTo(x + w - 2, y + cy);
      ctx.lineTo(x + w - 2, y + h - cy);
      ctx.lineTo(x + w - cx, y + h - 2);
      ctx.lineTo(x + cx, y + h - 2);
      ctx.lineTo(x + 2, y + h - cy);
      ctx.lineTo(x + 2, y + cy);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      drawBadgeCanvas(ctx, 'OR', x + w / 2, y + 2, theme.pillBg, vis.stroke, theme.ink);
    } else if (type === 'note') {
      const fold = Math.min(16, w * 0.15, h * 0.3);
      ctx.beginPath();
      ctx.moveTo(x + 1.5, y + 1.5);
      ctx.lineTo(x + w - fold - 1.5, y + 1.5);
      ctx.lineTo(x + w - 1.5, y + fold + 1.5);
      ctx.lineTo(x + w - 1.5, y + h - 1.5);
      ctx.lineTo(x + 1.5, y + h - 1.5);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(x + w - fold - 1.5, y + 1.5);
      ctx.lineTo(x + w - fold - 1.5, y + fold + 1.5);
      ctx.lineTo(x + w - 1.5, y + fold + 1.5);
      ctx.stroke();
    } else {
      drawRoundedRectPath(ctx, x + 1, y + 1, w - 2, h - 2, 3);
      ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  function drawArrowhead(ctx, tip, angle, color) {
    const len = 9, wing = 4.2;
    ctx.save();
    ctx.translate(tip.x, tip.y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-len, -wing);
    ctx.lineTo(-len, wing);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }

  function drawHollowDiamondMarker(ctx, tip, angle, color, bg) {
    ctx.save();
    ctx.translate(tip.x, tip.y);
    ctx.rotate(angle + Math.PI);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(5.5, -4);
    ctx.lineTo(11, 0);
    ctx.lineTo(5.5, 4);
    ctx.closePath();
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  function tokenizeRichLine(line, autoMath) {
    const MathMod = window.MermaidApp.Math;
    const raw = String(line || '').replace(/\$\$([\s\S]+?)\$\$/g, '$1').replace(/\$([^$\n]+?)\$/g, '$1');
    const tokens = [];
    const pushSpecial = (obj) => {
      const id = tokens.length;
      tokens.push(obj);
      return `\uE000C${id}\uE001`;
    };

    let s = raw;
    s = s.replace(/`([^`\n]+)`/g, (_, c) => pushSpecial({ kind: 'code', text: c }));

    if (autoMath) {
      let frac, g = 0;
      while ((frac = MathMod.findNextSlashFraction(s)) && g++ < 10) {
        s = s.slice(0, frac.start) + pushSpecial({
          kind: 'frac',
          num: MathMod.replaceSymbolsUnicode(frac.num),
          den: MathMod.replaceSymbolsUnicode(frac.den)
        }) + s.slice(frac.end);
      }

      const fns = ['frac', 'sqrt', 'cbrt', 'root', 'abs'];
      let pass = true, fg = 0;
      while (pass && fg++ < 12) {
        pass = false;
        for (const fn of fns) {
          const re = new RegExp(`\\b${fn}\\(`, 'g');
          const m = re.exec(s);
          if (m) {
            const open = m.index + fn.length;
            const close = MathMod.findMatchingParen(s, open);
            if (close !== -1) {
              const inner = s.slice(open + 1, close);
              let tok;
              if (fn === 'frac') {
                const args = MathMod.splitTopLevelArgs(inner);
                tok = { kind: 'frac', num: MathMod.replaceSymbolsUnicode(args[0] || ''), den: MathMod.replaceSymbolsUnicode(args[1] || '') };
              } else if (fn === 'sqrt') {
                tok = { kind: 'sqrt', index: '', inner: MathMod.replaceSymbolsUnicode(inner) };
              } else if (fn === 'cbrt') {
                tok = { kind: 'sqrt', index: '3', inner: MathMod.replaceSymbolsUnicode(inner) };
              } else if (fn === 'root') {
                const args = MathMod.splitTopLevelArgs(inner);
                tok = { kind: 'sqrt', index: MathMod.replaceSymbolsUnicode(args[0] || ''), inner: MathMod.replaceSymbolsUnicode(args[1] || '') };
              } else {
                tok = { kind: 'text', text: `|${MathMod.replaceSymbolsUnicode(inner)}|` };
              }
              s = s.slice(0, m.index) + pushSpecial(tok) + s.slice(close + 1);
              pass = true;
              break;
            }
          }
        }
      }

      s = s.replace(/\b([A-Za-z0-9]+)(?:_(\{[^}]+\}|\([^)]+\)|[A-Za-z0-9]+))?(?:\^(\{[^}]+\}|\([^)]+\)|-?[A-Za-z0-9]+))?/g, (full, base, sub, sup) => {
        if (!sub && !sup) return full;
        if (sub && !sup && /^[A-Za-z]{2,}$/.test(sub) && base.length >= 3) return full;
        const clean = (v) => (v ? MathMod.replaceSymbolsUnicode(v.replace(/^[\{\(]|[\}\)]$/g, '')) : '');
        return pushSpecial({ kind: 'script', base: MathMod.replaceSymbolsUnicode(base), sub: clean(sub), sup: clean(sup) });
      });

      s = MathMod.replaceSymbolsUnicode(s);
    }

    s = s.replace(/\*\*([^*]+)\*\*/g, (_, t) => pushSpecial({ kind: 'text', text: t, bold: true }));
    s = s.replace(/\*([^*]+)\*/g, (_, t) => pushSpecial({ kind: 'text', text: t, italic: true }));

    const out = [];
    const parts = s.split(/(\uE000C\d+\uE001|\s+)/);
    for (const p of parts) {
      if (!p) continue;
      const m = p.match(/^\uE000C(\d+)\uE001$/);
      if (m) out.push(tokens[Number(m[1])]);
      else out.push({ kind: 'text', text: p });
    }
    return out;
  }

  function setFont(ctx, size, opts = {}) {
    const style = opts.italic ? 'italic ' : '';
    const weight = opts.bold ? '700 ' : '500 ';
    const family = opts.mono
      ? '"JetBrains Mono", ui-monospace, Consolas, monospace'
      : '"Space Grotesk", system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.font = `${style}${weight}${size}px ${family}`;
  }

  function measureToken(ctx, tok, fs) {
    if (tok.kind === 'frac') {
      setFont(ctx, fs * 0.78);
      return { w: Math.max(ctx.measureText(tok.num).width, ctx.measureText(tok.den).width) + 8, h: fs * 1.95 };
    }
    if (tok.kind === 'sqrt') {
      setFont(ctx, fs * 0.92);
      return { w: ctx.measureText(tok.inner).width + fs * 0.85 + 6, h: fs * 1.35 };
    }
    if (tok.kind === 'script') {
      setFont(ctx, fs);
      const bw = ctx.measureText(tok.base).width;
      setFont(ctx, fs * 0.7);
      const sw = Math.max(tok.sup ? ctx.measureText(tok.sup).width : 0, tok.sub ? ctx.measureText(tok.sub).width : 0);
      return { w: bw + sw + 1, h: fs * 1.35 };
    }
    if (tok.kind === 'code') {
      setFont(ctx, fs * 0.88, { mono: true });
      return { w: ctx.measureText(tok.text).width + 8, h: fs * 1.3 };
    }
    setFont(ctx, fs, tok);
    return { w: ctx.measureText(tok.text).width, h: fs * 1.25 };
  }

  function drawToken(ctx, tok, x, midY, fs, color, theme) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;

    if (tok.kind === 'frac') {
      setFont(ctx, fs * 0.78);
      const w = Math.max(ctx.measureText(tok.num).width, ctx.measureText(tok.den).width) + 8;
      ctx.textAlign = 'center';
      ctx.fillText(tok.num, x + w / 2, midY - fs * 0.44);
      ctx.fillText(tok.den, x + w / 2, midY + fs * 0.48);
      ctx.beginPath();
      ctx.moveTo(x + 2, midY); ctx.lineTo(x + w - 2, midY);
      ctx.strokeStyle = color; ctx.lineWidth = 1.1; ctx.stroke();
      return w;
    }
    if (tok.kind === 'sqrt') {
      setFont(ctx, fs * 0.92);
      const iw = ctx.measureText(tok.inner).width;
      const rx = x + fs * 0.72, topY = midY - fs * 0.56, botY = midY + fs * 0.44;
      ctx.beginPath();
      ctx.moveTo(x + 1, midY + fs * 0.05); ctx.lineTo(x + fs * 0.25, midY + fs * 0.05);
      ctx.lineTo(x + fs * 0.42, botY); ctx.lineTo(rx, topY); ctx.lineTo(rx + iw + 4, topY);
      ctx.strokeStyle = color; ctx.lineWidth = 1.2; ctx.stroke();
      if (tok.index) { setFont(ctx, fs * 0.58); ctx.fillText(tok.index, x + 1, midY - fs * 0.28); }
      setFont(ctx, fs * 0.92); ctx.fillText(tok.inner, rx + 2, midY + 1);
      return iw + fs * 0.85 + 6;
    }
    if (tok.kind === 'script') {
      setFont(ctx, fs);
      const bw = ctx.measureText(tok.base).width;
      ctx.fillText(tok.base, x, midY);
      setFont(ctx, fs * 0.7);
      if (tok.sup) ctx.fillText(tok.sup, x + bw + 0.5, midY - fs * 0.34);
      if (tok.sub) ctx.fillText(tok.sub, x + bw + 0.5, midY + fs * 0.34);
      return bw + Math.max(tok.sup ? ctx.measureText(tok.sup).width : 0, tok.sub ? ctx.measureText(tok.sub).width : 0) + 1;
    }
    if (tok.kind === 'code') {
      setFont(ctx, fs * 0.88, { mono: true });
      const tw = ctx.measureText(tok.text).width;
      drawRoundedRectPath(ctx, x, midY - fs * 0.62, tw + 8, fs * 1.24, 2);
      ctx.fillStyle = theme.panelBg; ctx.fill();
      ctx.strokeStyle = theme.border; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.fillStyle = color; ctx.fillText(tok.text, x + 4, midY);
      return tw + 8;
    }
    setFont(ctx, fs, tok);
    ctx.fillText(tok.text, x, midY);
    return ctx.measureText(tok.text).width;
  }

  function layoutFormattedLines(ctx, text, maxW, fs, autoMath) {
    const rawLines = String(text || '').split('\n');
    const wrapped = [];
    for (const rl of rawLines) {
      const toks = tokenizeRichLine(rl, autoMath);
      if (!toks.length) { wrapped.push({ tokens: [], w: 0, h: fs * 1.25 }); continue; }
      let cur = [], curW = 0, curH = fs * 1.25;
      for (const tok of toks) {
        const m = measureToken(ctx, tok, fs);
        if (cur.length > 0 && curW + m.w > maxW && !(tok.kind === 'text' && /^\s+$/.test(tok.text))) {
          if (cur.length && cur[cur.length - 1].kind === 'text' && /^\s+$/.test(cur[cur.length - 1].text)) {
            curW -= measureToken(ctx, cur.pop(), fs).w;
          }
          wrapped.push({ tokens: cur, w: curW, h: curH });
          cur = []; curW = 0; curH = fs * 1.25;
          if (tok.kind === 'text' && /^\s+$/.test(tok.text)) continue;
        }
        cur.push(tok); curW += m.w; curH = Math.max(curH, m.h);
      }
      if (cur.length) wrapped.push({ tokens: cur, w: curW, h: curH });
    }
    return wrapped;
  }

  function drawNodeTextCanvas(ctx, node, color, theme) {
    if (!node.text || !node.text.trim()) return;
    let padX = 12, padTop = 8, padBot = 8;
    if (node.type === 'diamond') { padX = Math.max(24, node.w * 0.18); padTop = 16; padBot = 16; }
    else if (node.type === 'parallelogram') padX = 22;
    else if (node.type === 'subprocess') padX = 18;
    else if (node.type === 'cylinder') padTop = 20;
    else if (node.type === 'formula') { padX = 16; padTop = 12; }
    else if (node.type === 'gate_and' || node.type === 'gate_or') { padX = 20; padTop = 14; }
    else if (node.type === 'note') { padX = 14; padTop = 14; }
    else if (node.type === 'circle') padX = 8;

    const fs = node.fontSize || 13;
    const maxW = Math.max(24, node.w - padX * 2);
    const lines = layoutFormattedLines(ctx, node.text, maxW, fs, node.autoMath !== false);
    const totalH = lines.reduce((sum, l) => sum + l.h, 0);
    const boxCenterY = node.y + padTop + (node.h - padTop - padBot) / 2;
    let curY = boxCenterY - totalH / 2;

    for (const ln of lines) {
      const midY = curY + ln.h / 2;
      let curX = node.x + node.w / 2 - ln.w / 2;
      for (const tok of ln.tokens) {
        curX += drawToken(ctx, tok, curX, midY, fs, color, theme);
      }
      curY += ln.h;
    }
  }

  async function exportPng(state, notify) {
    if (!state.nodes.length) { notify('Nothing to export'); return; }
    if (document.fonts && document.fonts.ready) { try { await document.fonts.ready; } catch (_) {} }

    const Geo = window.MermaidApp.Geometry;
    const theme = Geo.getThemeTokens();
    const nodeMap = Object.fromEntries(state.nodes.map((n) => [n.id, n]));

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const expand = (px, py) => {
      if (px < minX) minX = px; if (py < minY) minY = py;
      if (px > maxX) maxX = px; if (py > maxY) maxY = py;
    };
    state.nodes.forEach((n) => { expand(n.x, n.y - 10); expand(n.x + n.w, n.y + n.h); });

    const pairCounts = {}, pairSeen = {};
    state.edges.forEach((e) => { const k = [e.from, e.to].sort().join('::'); pairCounts[k] = (pairCounts[k] || 0) + 1; });

    const computedEdges = [];
    state.edges.forEach((e) => {
      const s = nodeMap[e.from], t = nodeMap[e.to];
      if (!s || !t) return;
      const k = [e.from, e.to].sort().join('::');
      const idx = pairSeen[k] || 0; pairSeen[k] = idx + 1;
      const offset = pairCounts[k] > 1 ? (idx - (pairCounts[k] - 1) / 2) : 0;
      const geom = Geo.computeEdgeGeometry(e, s, t, offset);
      computedEdges.push({ edge: e, geom });
      expand(geom.mid.x - 60, geom.mid.y - 20);
      expand(geom.mid.x + 60, geom.mid.y + 20);
      if (geom.kind === 'bezier') { expand(geom.c1.x, geom.c1.y); expand(geom.c2.x, geom.c2.y); }
      else geom.pts.forEach((pt) => expand(pt.x, pt.y));
    });

    const pad = 48;
    const originX = Math.floor(minX - pad), originY = Math.floor(minY - pad);
    const exportW = Math.max(120, Math.ceil(maxX - minX + pad * 2));
    const exportH = Math.max(120, Math.ceil(maxY - minY + pad * 2));
    const scale = Math.max(2, Math.min(4, Math.floor((4096 / Math.max(exportW, exportH)) * 2) / 2));

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(exportW * scale);
    canvas.height = Math.round(exportH * scale);
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    ctx.fillStyle = theme.canvasBg;
    ctx.fillRect(0, 0, exportW, exportH);
    ctx.translate(-originX, -originY);

    for (const { edge, geom } of computedEdges) {
      const ev = Geo.resolveEdgeVisuals(edge, theme);
      ctx.save();
      ctx.strokeStyle = ev.color;
      ctx.lineWidth = 1.75;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.setLineDash(ev.dash ? ev.dash.split(' ').map(Number) : []);
      ctx.beginPath();
      if (geom.kind === 'bezier') {
        ctx.moveTo(geom.p1.x, geom.p1.y);
        ctx.bezierCurveTo(geom.c1.x, geom.c1.y, geom.c2.x, geom.c2.y, geom.p2.x, geom.p2.y);
      } else {
        geom.pts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
      }
      ctx.stroke();
      ctx.restore();

      const arrow = edge.arrow || 'end';
      const tipEnd = geom.kind === 'bezier' ? geom.p2 : geom.pts[geom.pts.length - 1];
      const tipStart = geom.kind === 'bezier' ? geom.p1 : geom.pts[0];
      if (arrow === 'end' || arrow === 'both') drawArrowhead(ctx, tipEnd, geom.endAngle, ev.color);
      if (edge.kind === 'dependency') drawHollowDiamondMarker(ctx, tipStart, geom.startAngle, ev.color, theme.canvasBg);
      else if (arrow === 'both') drawArrowhead(ctx, tipStart, geom.startAngle, ev.color);
    }

    for (const node of state.nodes) {
      const vis = Geo.resolveNodeVisuals(node.fill);
      drawShapeCanvas(ctx, node, vis, theme);
      drawNodeTextCanvas(ctx, node, vis.text, theme);
    }

    for (const { edge, geom } of computedEdges) {
      if (!edge.label || !edge.label.trim()) continue;
      const ev = Geo.resolveEdgeVisuals(edge, theme);
      const fs = 11.5;
      const lines = layoutFormattedLines(ctx, edge.label, 220, fs, true);
      const ln = lines[0];
      if (!ln) continue;
      const pw = ln.w + 14, ph = Math.max(20, ln.h + 6);
      ctx.save();
      drawRoundedRectPath(ctx, geom.mid.x - pw / 2, geom.mid.y - ph / 2, pw, ph, 3);
      ctx.fillStyle = theme.pillBg; ctx.fill();
      ctx.strokeStyle = ev.color; ctx.lineWidth = 1; ctx.stroke();
      let curX = geom.mid.x - ln.w / 2;
      for (const tok of ln.tokens) curX += drawToken(ctx, tok, curX, geom.mid.y, fs, ev.color, theme);
      ctx.restore();
    }

    canvas.toBlob((blob) => {
      if (!blob) { notify('PNG export failed'); return; }
      triggerDownload(blob, `${slugify(state.title)}.png`);
      notify(`Exported ${scale}x PNG`);
    }, 'image/png');
  }

  function exportSvg(state, notify) {
    if (!state.nodes.length) { notify('Nothing to export'); return; }
    const Geo = window.MermaidApp.Geometry;
    const MathMod = window.MermaidApp.Math;
    const theme = Geo.getThemeTokens();
    const minX = Math.min(...state.nodes.map((n) => n.x)) - 48;
    const minY = Math.min(...state.nodes.map((n) => n.y)) - 48;
    const maxX = Math.max(...state.nodes.map((n) => n.x + n.w)) + 48;
    const maxY = Math.max(...state.nodes.map((n) => n.y + n.h)) + 48;
    const vw = maxX - minX, vh = maxY - minY;
    const nodeMap = Object.fromEntries(state.nodes.map((n) => [n.id, n]));

    let edgesSvg = '';
    state.edges.forEach((e) => {
      const s = nodeMap[e.from], t = nodeMap[e.to];
      if (!s || !t) return;
      const ev = Geo.resolveEdgeVisuals(e, theme);
      const { d, mid } = Geo.computeEdgeGeometry(e, s, t, 0);
      const dash = ev.dash ? `stroke-dasharray="${ev.dash}"` : '';
      const me = e.arrow !== 'none' ? `marker-end="url(#${ev.markerEnd})"` : '';
      const ms = ev.markerStart ? `marker-start="url(#${ev.markerStart})"` : '';
      edgesSvg += `<path d="${d}" fill="none" stroke="${ev.color}" stroke-width="1.75" ${dash} ${me} ${ms} />`;
      if (e.label) {
        edgesSvg += `<text x="${mid.x}" y="${mid.y - 5}" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-size="11.5" fill="${ev.color}">${MathMod.escapeHtml(MathMod.replaceSymbolsUnicode(e.label))}</text>`;
      }
    });

    let nodesSvg = '';
    state.nodes.forEach((n) => {
      const vis = Geo.resolveNodeVisuals(n.fill);
      const shapeInner = Geo.buildShapeSvg(n.type, n.w, n.h, vis.fill, !!n.dashed, vis.stroke).replace(/^<svg[^>]*>|<\/svg>$/g, '');
      const lines = String(n.text || '').split('\n');
      const textLines = lines.map((ln, idx) =>
        `<tspan x="${n.w / 2}" dy="${idx === 0 ? 0 : 16}">${MathMod.escapeHtml(MathMod.replaceSymbolsUnicode(ln))}</tspan>`
      ).join('');
      nodesSvg += `<g transform="translate(${n.x},${n.y})">
        <svg width="${n.w}" height="${n.h}" viewBox="0 0 ${n.w} ${n.h}">${shapeInner}</svg>
        <text x="${n.w / 2}" y="${n.h / 2 - (lines.length - 1) * 7 + 4}" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-size="${n.fontSize || 13}" fill="${vis.text}">${textLines}</text>
      </g>`;
    });

    const mkArrow = (id, col) => `<marker id="${id}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse"><path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="${col}"/></marker>`;
    const svgDoc = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${vw}" height="${vh}" viewBox="${minX} ${minY} ${vw} ${vh}">
  <rect x="${minX}" y="${minY}" width="${vw}" height="${vh}" fill="${theme.canvasBg}"/>
  <defs>
    ${mkArrow('arrow-end', theme.ink)}
    ${mkArrow('arrow-yes', theme.edgeYes)}
    ${mkArrow('arrow-no', theme.edgeNo)}
    ${mkArrow('arrow-fallback', theme.edgeFallback)}
    ${mkArrow('arrow-dep', theme.edgeDep)}
    <marker id="marker-dep-diamond" viewBox="0 0 12 10" refX="1" refY="5" markerWidth="9" markerHeight="7.5" orient="auto"><polygon points="1,5 6,1.5 11,5 6,8.5" fill="${theme.canvasBg}" stroke="${theme.edgeDep}" stroke-width="1.3"/></marker>
  </defs>
  ${edgesSvg}
  ${nodesSvg}
</svg>`;
    triggerDownload(new Blob([svgDoc], { type: 'image/svg+xml;charset=utf-8' }), `${slugify(state.title)}.svg`);
    notify('Exported SVG');
  }

  function exportMmd(state, notify) {
    const wrap = (n) => {
      const lbl = `"${String(n.text || n.id).replace(/"/g, "'").replace(/\n/g, '<br/>')}"`;
      switch (n.type) {
        case 'stadium': return `([${lbl}])`;
        case 'diamond': return `{${lbl}}`;
        case 'gate_and':
        case 'gate_or': return `{{${lbl}}}`;
        case 'parallelogram': return `[/${lbl}/]`;
        case 'subprocess': return `[[${lbl}]]`;
        case 'cylinder': return `[(${lbl})]`;
        case 'circle': return `((${lbl}))`;
        default: return `[${lbl}]`;
      }
    };
    const lines = ['flowchart TD'];
    state.nodes.forEach((n) => lines.push(`    ${n.id}${wrap(n)}`));
    state.edges.forEach((e) => {
      const conn = (e.dashed || e.kind === 'no' || e.kind === 'fallback') ? '-.->' : (e.arrow === 'none' ? '---' : (e.arrow === 'both' ? '<-->' : '-->'));
      const lbl = e.label ? `|"${e.label.replace(/"/g, "'")}"|` : '';
      lines.push(`    ${e.from} ${conn}${lbl} ${e.to}`);
    });
    state.nodes.forEach((n) => {
      const dash = n.dashed ? ',stroke-dasharray: 5 5' : '';
      lines.push(`    style ${n.id} fill:${n.fill || '#FFFFFF'},stroke:#262626,stroke-width:1.5px,color:#262626${dash}`);
    });
    triggerDownload(new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }), `${slugify(state.title)}.mmd`);
    notify('Exported .mmd');
  }

  function exportJson(state, notify) {
    const data = { title: state.title, variables: state.variables || {}, nodes: state.nodes, edges: state.edges };
    triggerDownload(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `${slugify(state.title)}.json`);
    notify('Exported .json');
  }

  window.MermaidApp.Export = { exportPng, exportSvg, exportMmd, exportJson };
})();