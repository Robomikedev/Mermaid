window.MermaidApp = window.MermaidApp || {};

(function () {
  const BUILTIN_CONSTS = { pi: Math.PI, PI: Math.PI, e: Math.E, E: Math.E };
  const DEG = Math.PI / 180;

  function toNum(v, context = 'value') {
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) throw new Error(`Non-finite number in ${context}`);
      return v;
    }
    if (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v))) return Number(v);
    throw new Error(`Expected number for ${context}, got "${v}"`);
  }

  const BUILTIN_FNS = {
    sqrt: (x) => { const n = toNum(x, 'sqrt()'); if (n < 0) throw new Error(`sqrt() of negative number (${n})`); return Math.sqrt(n); },
    cbrt: (x) => Math.cbrt(toNum(x, 'cbrt()')),
    abs: (x) => Math.abs(toNum(x, 'abs()')),
    sin: (x) => Math.sin(toNum(x, 'sin()')),
    cos: (x) => Math.cos(toNum(x, 'cos()')),
    tan: (x) => Math.tan(toNum(x, 'tan()')),
    asin: (x) => { const n = toNum(x, 'asin()'); if (n < -1 || n > 1) throw new Error(`asin() out of range [-1, 1] (${n})`); return Math.asin(n); },
    acos: (x) => { const n = toNum(x, 'acos()'); if (n < -1 || n > 1) throw new Error(`acos() out of range [-1, 1] (${n})`); return Math.acos(n); },
    atan: (x) => Math.atan(toNum(x, 'atan()')),
    sind: (x) => Math.sin(toNum(x, 'sind()') * DEG),
    cosd: (x) => Math.cos(toNum(x, 'cosd()') * DEG),
    tand: (x) => Math.tan(toNum(x, 'tand()') * DEG),
    asind: (x) => { const n = toNum(x, 'asind()'); if (n < -1 || n > 1) throw new Error(`asind() out of range [-1, 1] (${n})`); return Math.asin(n) / DEG; },
    acosd: (x) => { const n = toNum(x, 'acosd()'); if (n < -1 || n > 1) throw new Error(`acosd() out of range [-1, 1] (${n})`); return Math.acos(n) / DEG; },
    atand: (x) => Math.atan(toNum(x, 'atand()')) / DEG,
    log: (x) => { const n = toNum(x, 'log()'); if (n <= 0) throw new Error(`log() requires positive input (${n})`); return Math.log10(n); },
    log10: (x) => { const n = toNum(x, 'log10()'); if (n <= 0) throw new Error(`log10() requires positive input (${n})`); return Math.log10(n); },
    ln: (x) => { const n = toNum(x, 'ln()'); if (n <= 0) throw new Error(`ln() requires positive input (${n})`); return Math.log(n); },
    exp: (x) => Math.exp(toNum(x, 'exp()')),
    pow: (a, b) => Math.pow(toNum(a, 'pow()'), toNum(b, 'pow()')),
    root: (n, x) => {
      const deg = toNum(n, 'root()'), val = toNum(x, 'root()');
      if (deg === 0) throw new Error('root() degree cannot be 0');
      if (val < 0 && deg % 2 === 0) throw new Error(`Even root of negative number (${val})`);
      return val < 0 ? -Math.pow(-val, 1 / deg) : Math.pow(val, 1 / deg);
    },
    frac: (a, b) => {
      const num = toNum(a, 'frac()'), den = toNum(b, 'frac()');
      if (den === 0) throw new Error('Division by zero in frac()');
      return num / den;
    },
    min: (...xs) => Math.min(...xs.map((v) => toNum(v, 'min()'))),
    max: (...xs) => Math.max(...xs.map((v) => toNum(v, 'max()'))),
    round: (x, d = 0) => { const f = Math.pow(10, toNum(d, 'round()')); return Math.round(toNum(x, 'round()') * f) / f; },
    floor: (x) => Math.floor(toNum(x, 'floor()')),
    ceil: (x) => Math.ceil(toNum(x, 'ceil()'))
  };

  const PREDICATE_FNS = new Set(['has', 'any', 'missing']);
  const RESERVED_WORDS = new Set(['true', 'false', 'and', 'or', 'not', 'else']);

  function isKnownValue(v) {
    return v !== undefined && v !== null && v !== '' && !(typeof v === 'number' && Number.isNaN(v));
  }

  function formatNumber(val) {
    if (typeof val !== 'number' || !Number.isFinite(val)) return String(val);
    if (Math.abs(val) < 1e-12) return '0';
    if (Math.abs(val) >= 1e7 || (Math.abs(val) > 0 && Math.abs(val) < 1e-4)) {
      return Number(val.toPrecision(5)).toExponential();
    }
    return String(Number(val.toFixed(6)));
  }

  function tokenize(input) {
    const tokens = [];
    const s = String(input || '').trim();
    let i = 0;

    while (i < s.length) {
      const ch = s[i];
      if (/\s/.test(ch)) { i++; continue; }

      const two = s.slice(i, i + 2);
      if (['==', '!=', '<=', '>=', '&&', '||'].includes(two)) {
        tokens.push({ type: 'op', value: two });
        i += 2;
        continue;
      }

      if ('+-*/^()<>,!'.includes(ch)) {
        tokens.push({ type: 'op', value: ch });
        i++;
        continue;
      }
      if (ch === '=') {
        tokens.push({ type: 'op', value: '==' });
        i++;
        continue;
      }

      if (ch === '"' || ch === "'") {
        const quote = ch;
        let j = i + 1, str = '';
        while (j < s.length && s[j] !== quote) {
          if (s[j] === '\\' && j + 1 < s.length) { str += s[j + 1]; j += 2; }
          else { str += s[j]; j++; }
        }
        if (j >= s.length) throw new Error('Unterminated string literal');
        tokens.push({ type: 'str', value: str });
        i = j + 1;
        continue;
      }

      if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(s[i + 1] || ''))) {
        let j = i;
        while (j < s.length && /[0-9.]/.test(s[j])) j++;
        if (j < s.length && (s[j] === 'e' || s[j] === 'E')) {
          let k = j + 1;
          if (s[k] === '+' || s[k] === '-') k++;
          if (/[0-9]/.test(s[k] || '')) { j = k; while (j < s.length && /[0-9]/.test(s[j])) j++; }
        }
        const raw = s.slice(i, j);
        const num = Number(raw);
        if (Number.isNaN(num)) throw new Error(`Invalid number "${raw}"`);
        tokens.push({ type: 'num', value: num });
        i = j;
        continue;
      }

      if (/[A-Za-z_\u0370-\u03FF]/.test(ch)) {
        let j = i + 1;
        while (j < s.length && /[A-Za-z0-9_\u0370-\u03FF]/.test(s[j])) j++;
        const word = s.slice(i, j);
        const lower = word.toLowerCase();
        if (lower === 'and') tokens.push({ type: 'op', value: '&&' });
        else if (lower === 'or') tokens.push({ type: 'op', value: '||' });
        else if (lower === 'not') tokens.push({ type: 'op', value: '!' });
        else if (lower === 'true') tokens.push({ type: 'bool', value: true });
        else if (lower === 'false') tokens.push({ type: 'bool', value: false });
        else tokens.push({ type: 'id', value: word });
        i = j;
        continue;
      }

      throw new Error(`Unexpected character "${ch}"`);
    }
    return tokens;
  }

  function extractVariables(expr) {
    try {
      const tokens = tokenize(expr);
      const vars = new Set();
      for (let i = 0; i < tokens.length; i++) {
        const t = tokens[i];
        if (t.type !== 'id') continue;
        const nextIsParen = tokens[i + 1]?.type === 'op' && tokens[i + 1].value === '(';
        if (nextIsParen && (BUILTIN_FNS[t.value] || PREDICATE_FNS.has(t.value))) continue;
        if (BUILTIN_CONSTS[t.value] !== undefined || RESERVED_WORDS.has(t.value.toLowerCase())) continue;
        vars.add(t.value);
      }
      return Array.from(vars);
    } catch {
      return [];
    }
  }

  function evaluateExpression(expr, vars = {}) {
    const trimmed = String(expr || '').trim();
    if (!trimmed) return { ok: false, error: 'Empty expression', missing: [] };
    if (trimmed.toLowerCase() === 'else' || trimmed.toLowerCase() === 'default') {
      return { ok: true, value: true, isFallback: true, missing: [] };
    }

    let tokens;
    try { tokens = tokenize(trimmed); }
    catch (err) { return { ok: false, error: err.message, missing: [] }; }

    let pos = 0;
    const missingSet = new Set();
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];
    const matchOp = (ops) => {
      const t = peek();
      if (t && t.type === 'op' && ops.includes(t.value)) { pos++; return t.value; }
      return null;
    };

    function parseOr() {
      let left = parseAnd();
      while (matchOp(['||'])) { const r = parseAnd(); left = Boolean(left) || Boolean(r); }
      return left;
    }

    function parseAnd() {
      let left = parseCompare();
      while (matchOp(['&&'])) { const r = parseCompare(); left = Boolean(left) && Boolean(r); }
      return left;
    }

    function compareVals(a, b, op) {
      if (a === undefined || b === undefined) return false;
      const na = typeof a === 'number' ? a : (typeof a === 'string' && a.trim() !== '' && !Number.isNaN(Number(a)) ? Number(a) : null);
      const nb = typeof b === 'number' ? b : (typeof b === 'string' && b.trim() !== '' && !Number.isNaN(Number(b)) ? Number(b) : null);
      if (na !== null && nb !== null) {
        if (op === '==') return Math.abs(na - nb) < 1e-9;
        if (op === '!=') return Math.abs(na - nb) >= 1e-9;
        if (op === '<')  return na < nb;
        if (op === '<=') return na <= nb + 1e-9;
        if (op === '>')  return na > nb;
        if (op === '>=') return na >= nb - 1e-9;
      }
      const sa = String(a).trim().toLowerCase();
      const sb = String(b).trim().toLowerCase();
      if (op === '==') return sa === sb;
      if (op === '!=') return sa !== sb;
      return false;
    }

    function parseCompare() {
      let left = parseAdd();
      const op = matchOp(['==', '!=', '<', '<=', '>', '>=']);
      if (op) return compareVals(left, parseAdd(), op);
      return left;
    }

    function parseAdd() {
      let left = parseMul();
      let op;
      while ((op = matchOp(['+', '-']))) {
        const right = parseMul();
        if (left === undefined || right === undefined) { left = undefined; continue; }
        left = op === '+' ? toNum(left, 'addition') + toNum(right, 'addition') : toNum(left, 'subtraction') - toNum(right, 'subtraction');
      }
      return left;
    }

    function parseMul() {
      let left = parseUnary();
      let op;
      while ((op = matchOp(['*', '/']))) {
        const right = parseUnary();
        if (left === undefined || right === undefined) { left = undefined; continue; }
        if (op === '/') {
          const denom = toNum(right, 'division');
          if (denom === 0) throw new Error('Division by zero');
          left = toNum(left, 'division') / denom;
        } else {
          left = toNum(left, 'multiplication') * toNum(right, 'multiplication');
        }
      }
      return left;
    }

    function parseUnary() {
      const op = matchOp(['-', '+', '!']);
      if (op === '-') { const v = parseUnary(); return v === undefined ? undefined : -toNum(v, 'negation'); }
      if (op === '+') { const v = parseUnary(); return v === undefined ? undefined : toNum(v, 'unary +'); }
      if (op === '!') return !Boolean(parseUnary());
      return parsePower();
    }

    function parsePower() {
      const base = parsePrimary();
      if (matchOp(['^'])) {
        const exp = parseUnary();
        if (base === undefined || exp === undefined) return undefined;
        return Math.pow(toNum(base, 'power'), toNum(exp, 'exponent'));
      }
      return base;
    }

    function parsePrimary() {
      const t = peek();
      if (!t) throw new Error('Unexpected end of expression');

      if (t.type === 'num' || t.type === 'str' || t.type === 'bool') { consume(); return t.value; }

      if (t.type === 'op' && t.value === '(') {
        consume();
        const val = parseOr();
        if (!matchOp([')'])) throw new Error('Missing closing ")"');
        return val;
      }

      if (t.type === 'id') {
        consume();
        const name = t.value;

        if (matchOp(['('])) {
          if (PREDICATE_FNS.has(name)) {
            const names = [];
            if (!matchOp([')'])) {
              do {
                const argTok = consume();
                if (!argTok || (argTok.type !== 'id' && argTok.type !== 'str')) throw new Error(`${name}() expects variable names`);
                names.push(argTok.value);
              } while (matchOp([',']));
              if (!matchOp([')'])) throw new Error(`Missing ")" after ${name}()`);
            }
            if (name === 'has') return names.length > 0 && names.every((n) => isKnownValue(vars[n]));
            if (name === 'any') return names.some((n) => isKnownValue(vars[n]));
            if (name === 'missing') return names.some((n) => !isKnownValue(vars[n]));
          }

          const fn = BUILTIN_FNS[name];
          if (!fn) throw new Error(`Unknown function "${name}()"`);
          const args = [];
          if (!matchOp([')'])) {
            do { args.push(parseOr()); } while (matchOp([',']));
            if (!matchOp([')'])) throw new Error(`Missing ")" after ${name}()`);
          }
          if (args.some((a) => a === undefined)) return undefined;
          return fn(...args);
        }

        if (BUILTIN_CONSTS[name] !== undefined) return BUILTIN_CONSTS[name];
        if (!isKnownValue(vars[name])) { missingSet.add(name); return undefined; }
        return vars[name];
      }

      throw new Error(`Unexpected token "${t.value}"`);
    }

    try {
      const val = parseOr();
      if (pos < tokens.length) throw new Error(`Unexpected "${tokens[pos].value}"`);
      if (missingSet.size > 0) {
        return { ok: false, missing: Array.from(missingSet), error: `Missing: ${Array.from(missingSet).join(', ')}` };
      }
      if (typeof val === 'number' && !Number.isFinite(val)) {
        return { ok: false, missing: [], error: 'Result is not finite (NaN / Infinity)' };
      }
      return { ok: true, value: val, missing: [] };
    } catch (err) {
      return { ok: false, missing: Array.from(missingSet), error: err.message };
    }
  }

  function validateSyntax(expr) {
    const trimmed = String(expr || '').trim();
    if (!trimmed) return { valid: true, vars: [] };
    if (trimmed.toLowerCase() === 'else' || trimmed.toLowerCase() === 'default') return { valid: true, vars: [] };
    try {
      const vars = extractVariables(trimmed);
      const dummy = {};
      vars.forEach((v) => { dummy[v] = 0.5; });
      const res = evaluateExpression(trimmed, dummy);
      return { valid: res.ok || res.missing.length > 0, error: res.error, vars };
    } catch (err) {
      return { valid: false, error: err.message, vars: [] };
    }
  }

  function buildSubstitutionString(expr, vars) {
    try {
      const tokens = tokenize(expr);
      return tokens.map((t, idx) => {
        if (t.type === 'id') {
          const nextIsParen = tokens[idx + 1]?.type === 'op' && tokens[idx + 1].value === '(';
          if (!nextIsParen && isKnownValue(vars[t.value])) {
            return typeof vars[t.value] === 'number' ? formatNumber(vars[t.value]) : String(vars[t.value]);
          }
          return t.value;
        }
        if (t.type === 'op' && ['+', '-', '*', '/', '==', '!=', '<=', '>='].includes(t.value)) return ` ${t.value} `;
        return String(t.value);
      }).join('').replace(/\s+/g, ' ').trim();
    } catch {
      return expr;
    }
  }

  function normalizeDiagramJson(rawTextOrObj) {
    let data = rawTextOrObj;
    if (typeof rawTextOrObj === 'string') {
      let cleaned = rawTextOrObj.trim();
      cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
      data = JSON.parse(cleaned);
    }
    if (!data || typeof data !== 'object' || !Array.isArray(data.nodes)) {
      throw new Error('JSON must contain a "nodes" array.');
    }

    const defs = window.MermaidApp.CONSTANTS.SHAPE_DEFS;
    const validTypes = new Set(defs.map((d) => d.type));
    const validEdgeKinds = new Set(window.MermaidApp.CONSTANTS.EDGE_KINDS.map((k) => k.kind));

    let needsLayout = Boolean(data.autoLayout);
    const seenNodeIds = new Set();

    const nodes = data.nodes.map((raw, idx) => {
      const id = String(raw.id || `n${idx + 1}`);
      seenNodeIds.add(id);
      const type = validTypes.has(raw.type) ? raw.type : 'rect';
      const def = defs.find((d) => d.type === type) || defs[1];
      const hasCoords = typeof raw.x === 'number' && typeof raw.y === 'number';
      if (!hasCoords) needsLayout = true;

      let logic;
      if (raw.logic && typeof raw.logic === 'object') {
        logic = {};
        if (Array.isArray(raw.logic.inputs)) {
          logic.inputs = raw.logic.inputs
            .filter((inp) => inp && inp.var)
            .map((inp) => ({
              var: String(inp.var).trim(),
              label: String(inp.label || inp.var).trim(),
              unit: inp.unit ? String(inp.unit).trim() : '',
              choices: Array.isArray(inp.choices) ? inp.choices.map(String) : []
            }));
        }
        if (Array.isArray(raw.logic.requires)) logic.requires = raw.logic.requires.map((s) => String(s).trim()).filter(Boolean);
        if (Array.isArray(raw.logic.anyOf)) logic.anyOf = raw.logic.anyOf.map((s) => String(s).trim()).filter(Boolean);
        if (raw.logic.target) logic.target = String(raw.logic.target).trim();
        if (raw.logic.expr) logic.expr = String(raw.logic.expr).trim();
        if (raw.logic.unit) logic.unit = String(raw.logic.unit).trim();
      }

      return {
        id, type,
        x: hasCoords ? raw.x : 0,
        y: hasCoords ? raw.y : 0,
        w: typeof raw.w === 'number' ? raw.w : def.defaultW,
        h: typeof raw.h === 'number' ? raw.h : def.defaultH,
        _autoSize: typeof raw.w !== 'number' || typeof raw.h !== 'number',
        text: raw.text !== undefined ? String(raw.text) : (raw.label !== undefined ? String(raw.label) : def.defaultText),
        fill: raw.fill || def.defaultFill,
        dashed: Boolean(raw.dashed),
        fontSize: typeof raw.fontSize === 'number' ? raw.fontSize : 13,
        autoMath: raw.autoMath !== false,
        logic
      };
    });

    const rawEdges = Array.isArray(data.edges) ? data.edges : [];
    const edges = rawEdges
      .filter((e) => e && seenNodeIds.has(String(e.from)) && seenNodeIds.has(String(e.to)))
      .map((e, idx) => {
        const kind = validEdgeKinds.has(e.kind) ? e.kind : 'flow';
        return {
          id: String(e.id || `e${idx + 1}`),
          from: String(e.from),
          to: String(e.to),
          label: e.label !== undefined ? String(e.label) : '',
          kind,
          condition: e.condition ? String(e.condition).trim() : '',
          route: ['curved', 'straight', 'elbow'].includes(e.route) ? e.route : 'curved',
          dashed: e.dashed !== undefined ? Boolean(e.dashed) : (kind === 'no' || kind === 'fallback'),
          arrow: ['end', 'both', 'none'].includes(e.arrow) ? e.arrow : 'end',
          sourcePort: e.sourcePort || 'auto',
          targetPort: e.targetPort || 'auto'
        };
      });

    return {
      title: String(data.title || 'Imported Flowchart').trim(),
      variables: (data.variables && typeof data.variables === 'object') ? data.variables : {},
      nodes, edges, needsLayout
    };
  }

  window.MermaidApp.Solver = {
    isKnownValue, formatNumber, extractVariables,
    evaluateExpression, validateSyntax, buildSubstitutionString, normalizeDiagramJson
  };
})();