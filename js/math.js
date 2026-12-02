window.MermaidApp = window.MermaidApp || {};

(function () {
  const LATEX_SYMBOLS = {
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', theta: 'θ',
    lambda: 'λ', mu: 'μ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ',
    phi: 'φ', varphi: 'φ', psi: 'ψ', omega: 'ω',
    Delta: 'Δ', Gamma: 'Γ', Theta: 'Θ', Lambda: 'Λ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Omega: 'Ω',
    infty: '∞', pm: '±', mp: '∓', times: '×', div: '÷', cdot: '·',
    le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', approx: '≈',
    sum: '∑', prod: '∏', int: '∫', partial: '∂', nabla: '∇', circ: '°',
    rightarrow: '→', to: '→', leftarrow: '←', Rightarrow: '⇒', Leftarrow: '⇐'
  };

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function renderLatex(tex, displayMode) {
    if (typeof katex !== 'undefined') {
      try {
        return katex.renderToString(tex, { throwOnError: false, displayMode: !!displayMode, strict: false });
      } catch (_) {}
    }
    return escapeHtml(replaceSymbolsUnicode(tex));
  }

  function findMatchingParen(str, openIdx) {
    let depth = 0;
    for (let i = openIdx; i < str.length; i++) {
      if (str[i] === '(') depth++;
      else if (str[i] === ')') {
        depth--;
        if (depth === 0) return i;
      }
    }
    return -1;
  }

  function splitTopLevelArgs(inner) {
    const args = [];
    let depth = 0, last = 0;
    for (let i = 0; i < inner.length; i++) {
      const ch = inner[i];
      if (ch === '(' || ch === '{' || ch === '[') depth++;
      else if (ch === ')' || ch === '}' || ch === ']') depth--;
      else if (ch === ',' && depth === 0) {
        args.push(inner.slice(last, i).trim());
        last = i + 1;
      }
    }
    args.push(inner.slice(last).trim());
    return args;
  }

  function stripOuterParens(s) {
    const t = s.trim();
    if (t.startsWith('(') && findMatchingParen(t, 0) === t.length - 1) return t.slice(1, -1).trim();
    return t;
  }

  function shorthandToLatex(expr) {
    let s = expr.trim();
    const fnNames = ['sqrt', 'cbrt', 'root', 'frac', 'abs'];
    let changed = true, guard = 0;
    while (changed && guard++ < 20) {
      changed = false;
      for (const fn of fnNames) {
        const re = new RegExp(`\\b${fn}\\(`, 'g');
        const m = re.exec(s);
        if (m) {
          const openIdx = m.index + fn.length;
          const closeIdx = findMatchingParen(s, openIdx);
          if (closeIdx !== -1) {
            const inner = s.slice(openIdx + 1, closeIdx);
            let repl = '';
            if (fn === 'sqrt') repl = `\\sqrt{${shorthandToLatex(inner)}}`;
            else if (fn === 'cbrt') repl = `\\sqrt[3]{${shorthandToLatex(inner)}}`;
            else if (fn === 'abs') repl = `\\left|${shorthandToLatex(inner)}\\right|`;
            else if (fn === 'root') {
              const args = splitTopLevelArgs(inner);
              repl = args.length >= 2 ? `\\sqrt[${shorthandToLatex(args[0])}]{${shorthandToLatex(args[1])}}` : `\\sqrt{${shorthandToLatex(inner)}}`;
            } else if (fn === 'frac') {
              const args = splitTopLevelArgs(inner);
              repl = args.length >= 2 ? `\\frac{${shorthandToLatex(args[0])}}{${shorthandToLatex(args[1])}}` : inner;
            }
            s = s.slice(0, m.index) + repl + s.slice(closeIdx + 1);
            changed = true;
            break;
          }
        }
      }
    }
    s = s.replace(/\^\(([^()]+)\)/g, '^{$1}');
    s = s.replace(/_\(([^()]+)\)/g, '_{$1}');
    s = s.replace(/\^(-[A-Za-z0-9]+)/g, '^{$1}');
    s = s.replace(/\+\-/g, '\\pm ');
    s = s.replace(/<=/g, '\\le ');
    s = s.replace(/>=/g, '\\ge ');
    s = s.replace(/!=/g, '\\ne ');
    s = s.replace(/~=/g, '\\approx ');
    s = s.replace(/\*/g, '\\cdot ');
    s = s.replace(/°/g, '^\\circ');
    return s;
  }

  function replaceSymbolsUnicode(str) {
    let s = String(str);
    s = s.replace(/\\([A-Za-z]+)/g, (m, name) => LATEX_SYMBOLS[name] || m);
    s = s.replace(/\+\-/g, '±')
         .replace(/<=/g, '≤')
         .replace(/>=/g, '≥')
         .replace(/!=/g, '≠')
         .replace(/~=/g, '≈')
         .replace(/=>/g, '⇒')
         .replace(/->/g, '→');
    return s;
  }

  const FRAC_STOPWORDS = new Set([
    'i','o','or','no','if','in','on','to','at','by','of','is','as','go','do','ok','up','am','pm','and','yes','end'
  ]);

  function isLikelyMathFraction(lhs, rhs) {
    const l = lhs.trim(), r = rhs.trim();
    if (!l || !r) return false;
    if (l.toLowerCase() === 'i' && r.toLowerCase() === 'o') return false;
    if (/[0-9^_\\+\-()]/.test(l) || /[0-9^_\\+\-()]/.test(r)) return true;
    if (l.length <= 2 && r.length <= 2 && !FRAC_STOPWORDS.has(l.toLowerCase()) && !FRAC_STOPWORDS.has(r.toLowerCase())) return true;
    return false;
  }

  function findNextSlashFraction(s) {
    for (let i = 0; i < s.length; i++) {
      if (s[i] !== '/') continue;
      let lEnd = i - 1;
      while (lEnd >= 0 && s[lEnd] === ' ') lEnd--;
      if (lEnd < 0) continue;
      let lStart = -1, lhsIsParen = false;
      if (s[lEnd] === ')') {
        let d = 0;
        for (let j = lEnd; j >= 0; j--) {
          if (s[j] === ')') d++;
          else if (s[j] === '(') { d--; if (d === 0) { lStart = j; break; } }
        }
        lhsIsParen = lStart !== -1;
      } else {
        let j = lEnd;
        while (j >= 0 && /[A-Za-z0-9_.^\\+\-]/.test(s[j])) j--;
        lStart = j + 1;
      }
      if (lStart === -1 || lStart > lEnd) continue;

      let rStart = i + 1;
      while (rStart < s.length && s[rStart] === ' ') rStart++;
      if (rStart >= s.length) continue;
      let rEnd = -1, rhsIsParen = false;
      if (s[rStart] === '(') {
        rEnd = findMatchingParen(s, rStart);
        rhsIsParen = rEnd !== -1;
      } else {
        let j = rStart;
        while (j < s.length && /[A-Za-z0-9_.^\\]/.test(s[j])) j++;
        rEnd = j - 1;
      }
      if (rEnd === -1 || rEnd < rStart) continue;
      if (s[rEnd + 1] === '/' || s[lStart - 1] === '/') continue;

      const rawL = s.slice(lStart, lEnd + 1);
      const rawR = s.slice(rStart, rEnd + 1);
      if (!lhsIsParen && !rhsIsParen && !isLikelyMathFraction(rawL, rawR)) continue;
      return { start: lStart, end: rEnd + 1, num: stripOuterParens(rawL), den: stripOuterParens(rawR) };
    }
    return null;
  }

  function formatLine(rawLine, autoMath) {
    if (!rawLine) return '';
    const tokens = [];
    const pushTok = (html) => {
      const idx = tokens.length;
      tokens.push(html);
      return `\uE000T${idx}\uE001`;
    };

    let s = rawLine;
    s = s.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => pushTok(renderLatex(shorthandToLatex(tex), true)));
    s = s.replace(/\$([^$\n]+?)\$/g, (_, tex) => pushTok(renderLatex(shorthandToLatex(tex), false)));
    s = s.replace(/`([^`\n]+)`/g, (_, code) =>
      pushTok(`<code style="padding:0 3px;background:var(--bg-panel);border:1px solid var(--border);border-radius:2px;font-family:var(--font-mono);font-size:0.88em;">${escapeHtml(code)}</code>`)
    );

    if (autoMath) {
      let guard = 0, frac;
      while ((frac = findNextSlashFraction(s)) && guard++ < 12) {
        const html = renderLatex(`\\frac{${shorthandToLatex(frac.num)}}{${shorthandToLatex(frac.den)}}`, false);
        s = s.slice(0, frac.start) + pushTok(html) + s.slice(frac.end);
      }

      const fnList = ['sqrt', 'cbrt', 'frac', 'root', 'abs'];
      let fnPass = true, fnGuard = 0;
      while (fnPass && fnGuard++ < 15) {
        fnPass = false;
        for (const fn of fnList) {
          const re = new RegExp(`\\b${fn}\\(`, 'g');
          const m = re.exec(s);
          if (m) {
            const openIdx = m.index + fn.length;
            const closeIdx = findMatchingParen(s, openIdx);
            if (closeIdx !== -1) {
              const fullCall = s.slice(m.index, closeIdx + 1);
              s = s.slice(0, m.index) + pushTok(renderLatex(shorthandToLatex(fullCall), false)) + s.slice(closeIdx + 1);
              fnPass = true;
              break;
            }
          }
        }
      }

      s = s.replace(/\\([A-Za-z]+)(?:_(\{[^}]+\}|\([^)]+\)|[A-Za-z0-9]+))?(?:\^(\{[^}]+\}|\([^)]+\)|-?[A-Za-z0-9]+))?/g, (match) =>
        pushTok(renderLatex(shorthandToLatex(match), false))
      );

      s = s.replace(/\b([A-Za-z0-9]+)((?:\^\{[^}]+\}|\^\([^)]+\)|\^-?[A-Za-z0-9]+|_\{[^}]+\}|_\([^)]+\)|_[A-Za-z0-9]+)+)/g, (full, base, mods) => {
        if (/^_[A-Za-z]{2,}$/.test(mods) && base.length >= 3) return full;
        return pushTok(renderLatex(shorthandToLatex(full), false));
      });

      s = s.replace(/\+\-/g, '±')
           .replace(/<=/g, '≤')
           .replace(/>=/g, '≥')
           .replace(/!=/g, '≠')
           .replace(/~=/g, '≈')
           .replace(/=>/g, '⇒')
           .replace(/->/g, '→');
    }

    let out = escapeHtml(s);
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    out = out.replace(/\uE000T(\d+)\uE001/g, (_, idx) => tokens[Number(idx)]);
    return out;
  }

  function formatRichText(text, autoMath = true) {
    if (!text) return '<span style="opacity:0.45;font-style:italic;">Empty</span>';
    return String(text).split('\n').map((line) => formatLine(line, autoMath)).join('<br>');
  }

  window.MermaidApp.Math = {
    escapeHtml,
    formatRichText,
    replaceSymbolsUnicode,
    findMatchingParen,
    splitTopLevelArgs,
    findNextSlashFraction
  };
})();