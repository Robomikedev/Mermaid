window.MermaidApp = window.MermaidApp || {};

(function () {
  const VALID_VAR_RE = /^[A-Za-z_\u0370-\u03FF][A-Za-z0-9_\u0370-\u03FF]*$/;
  const runtimeLog = [];
  const listeners = new Set();

  function emitChange() {
    listeners.forEach((fn) => { try { fn(); } catch (_) {} });
  }

  function onChange(fn) { listeners.add(fn); }

  function recordRuntime(level, source, message, meta = {}) {
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    runtimeLog.unshift({
      id: `rt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      level: level || 'error', // 'error' | 'warn'
      source: source || 'App',
      message: String(message || 'Unknown error'),
      detail: meta.detail ? String(meta.detail) : '',
      nodeId: meta.nodeId || null,
      edgeId: meta.edgeId || null,
      time
    });
    if (runtimeLog.length > 80) runtimeLog.pop();
    emitChange();
  }

  function clearRuntime() {
    runtimeLog.length = 0;
    emitChange();
  }

  function getRuntimeLog() {
    return runtimeLog.slice();
  }

  function installGlobalCatchers() {
    window.addEventListener('error', (event) => {
      const msg = event.message || 'Uncaught script error';
      const loc = event.filename ? `${event.filename.split('/').pop()}:${event.lineno}:${event.colno}` : '';
      recordRuntime('error', 'Runtime', msg, { detail: event.error?.stack || loc });
    });
    window.addEventListener('unhandledrejection', (event) => {
      const r = event.reason;
      const msg = r instanceof Error ? r.message : String(r || 'Unhandled promise rejection');
      recordRuntime('error', 'Async', msg, { detail: r instanceof Error ? (r.stack || '') : '' });
    });
  }

  function shortLabel(node) {
    if (!node) return 'Node';
    return (node.text || node.id).replace(/\n/g, ' ').slice(0, 26);
  }

  function analyzeDiagram(state) {
    const S = window.MermaidApp.Solver;
    const issues = [];
    const nodeSeverity = {}; // nodeId -> 'error' | 'warn'
    const edgeSeverity = {}; // edgeId -> 'error' | 'warn'

    const addIssue = (severity, title, message, target = {}) => {
      issues.push({ severity, title, message, ...target });
      if (target.nodeId) {
        if (severity === 'error' || !nodeSeverity[target.nodeId]) nodeSeverity[target.nodeId] = severity;
      }
      if (target.edgeId) {
        if (severity === 'error' || !edgeSeverity[target.edgeId]) edgeSeverity[target.edgeId] = severity;
      }
    };

    const nodes = state.nodes || [];
    const edges = state.edges || [];
    const nodeMap = Object.fromEntries(nodes.map((n) => [n.id, n]));

    // Collect all declared variables (inputs, formula outputs, variables metadata)
    const declaredVars = new Set(Object.keys(state.variables || {}));
    nodes.forEach((n) => {
      if (n.logic?.inputs) n.logic.inputs.forEach((i) => { if (i.var) declaredVars.add(i.var); });
      if (n.logic?.target) declaredVars.add(n.logic.target);
    });

    // 1. Validate Nodes
    nodes.forEach((n) => {
      const lbl = shortLabel(n);
      const outEdges = edges.filter((e) => e.from === n.id);

      if (n.type === 'formula') {
        const target = n.logic?.target?.trim() || '';
        const expr = n.logic?.expr?.trim() || '';
        if (!target) {
          addIssue('warn', 'Missing output variable', `"${lbl}" has no Output Var set.`, { nodeId: n.id, openLogic: true });
        } else if (!VALID_VAR_RE.test(target)) {
          addIssue('error', 'Invalid variable name', `"${target}" in "${lbl}" contains spaces or invalid symbols.`, { nodeId: n.id, openLogic: true });
        }
        if (!expr) {
          addIssue('error', 'Empty formula expression', `"${lbl}" has no expression to compute.`, { nodeId: n.id, openLogic: true });
        } else {
          const check = S.validateSyntax(expr);
          if (!check.valid) {
            addIssue('error', 'Formula syntax error', `"${lbl}": ${check.error}`, { nodeId: n.id, openLogic: true });
          } else {
            check.vars.forEach((v) => {
              if (!declaredVars.has(v)) {
                addIssue('warn', 'Undeclared variable', `"${lbl}" uses "${v}", which isn't prompted by any Input shape.`, { nodeId: n.id, openLogic: true });
              }
            });
          }
        }
      }

      if (n.type === 'parallelogram' && n.logic?.inputs?.length) {
        const seenVars = new Set();
        n.logic.inputs.forEach((inp) => {
          const v = (inp.var || '').trim();
          if (!v || !VALID_VAR_RE.test(v)) {
            addIssue('error', 'Invalid input variable', `"${lbl}" has invalid var name "${v || '(blank)'}".`, { nodeId: n.id, openLogic: true });
          } else if (seenVars.has(v)) {
            addIssue('warn', 'Duplicate input variable', `"${lbl}" asks for "${v}" more than once.`, { nodeId: n.id, openLogic: true });
          }
          seenVars.add(v);
        });
      }

      if (n.type === 'gate_and' || n.type === 'gate_or') {
        const reqs = n.type === 'gate_and' ? (n.logic?.requires || []) : (n.logic?.anyOf || n.logic?.requires || []);
        if (!reqs.length) {
          addIssue('warn', 'Empty logic gate', `"${lbl}" has no variables listed to check.`, { nodeId: n.id, openLogic: true });
        } else {
          reqs.forEach((v) => {
            if (!declaredVars.has(v)) {
              addIssue('warn', 'Undeclared gate variable', `"${lbl}" checks "${v}", which is never prompted or computed.`, { nodeId: n.id, openLogic: true });
            }
          });
        }
        if (outEdges.length < 2) {
          addIssue('warn', 'Incomplete gate branching', `"${lbl}" should connect both a Yes and a No/Fallback path.`, { nodeId: n.id });
        }
      }

      if (n.type === 'diamond' && outEdges.length > 0) {
        const hasCond = outEdges.some((e) => e.condition && e.condition.trim());
        const hasElse = outEdges.some((e) => ['else', 'default'].includes((e.condition || '').trim().toLowerCase()));
        if (hasCond && !hasElse) {
          addIssue('warn', 'Decision missing "else" fallback', `"${lbl}" uses auto-conditions but has no "else" branch.`, { nodeId: n.id });
        }
      }
    });

    // 2. Validate Edges
    edges.forEach((e) => {
      if (!nodeMap[e.from] || !nodeMap[e.to]) {
        addIssue('error', 'Dangling connector', `Line "${e.label || e.id}" points to a deleted shape.`, { edgeId: e.id });
        return;
      }
      if (e.condition && e.condition.trim()) {
        const check = S.validateSyntax(e.condition);
        if (!check.valid) {
          addIssue('error', 'Condition syntax error', `Line "${e.label || 'unnamed'}": ${check.error}`, { edgeId: e.id, openLogic: true });
        } else {
          check.vars.forEach((v) => {
            if (!declaredVars.has(v)) {
              addIssue('warn', 'Undeclared condition var', `Line "${e.label || 'unnamed'}" checks "${v}", which isn't defined.`, { edgeId: e.id, openLogic: true });
            }
          });
        }
      }
    });

    // 3. Graph Connectivity (Unreachable / Orphan nodes when >1 node)
    if (nodes.length > 1) {
      const incoming = new Set(edges.map((e) => e.to));
      const outgoing = new Set(edges.map((e) => e.from));
      const roots = nodes.filter((n) => !incoming.has(n.id) && outgoing.has(n.id));
      const startRoots = roots.length ? roots : [nodes[0]];
      const reachable = new Set();
      const q = startRoots.map((n) => n.id);
      while (q.length) {
        const cur = q.shift();
        if (reachable.has(cur)) continue;
        reachable.add(cur);
        edges.filter((e) => e.from === cur).forEach((e) => { if (!reachable.has(e.to)) q.push(e.to); });
      }
      nodes.forEach((n) => {
        if (!reachable.has(n.id)) {
          const isolated = !incoming.has(n.id) && !outgoing.has(n.id);
          addIssue('warn', isolated ? 'Disconnected shape' : 'Unreachable shape', `"${shortLabel(n)}" is not connected to the main flow.`, { nodeId: n.id });
        }
      });
    }

    const errorCount = issues.filter((i) => i.severity === 'error').length;
    const warnCount = issues.filter((i) => i.severity === 'warn').length;
    return { issues, nodeSeverity, edgeSeverity, errorCount, warnCount };
  }

  function buildErrorReport(state, analysis) {
    const ver = window.MermaidApp.VERSION || 'dev';
    const lines = [
      `Mermaid Diagnostics Report (${ver})`,
      `Diagram: ${state.title} (${state.nodes.length} shapes, ${state.edges.length} lines)`,
      `Viewport: ${window.innerWidth}x${window.innerHeight}`,
      '',
      `-- Diagram Checks (${analysis.errorCount} errors, ${analysis.warnCount} warnings) --`
    ];
    if (!analysis.issues.length) lines.push('  No diagram issues found.');
    else analysis.issues.forEach((i) => lines.push(`  [${i.severity.toUpperCase()}] ${i.title}: ${i.message}`));

    lines.push('', `-- Runtime Log (${runtimeLog.length}) --`);
    if (!runtimeLog.length) lines.push('  No runtime errors.');
    else runtimeLog.forEach((r) => lines.push(`  [${r.time}] [${r.source}] ${r.message}${r.detail ? '\n    ' + r.detail.split('\n')[0] : ''}`));

    return lines.join('\n');
  }

  window.MermaidApp.Diagnostics = {
    installGlobalCatchers,
    recordRuntime,
    clearRuntime,
    getRuntimeLog,
    onChange,
    analyzeDiagram,
    buildErrorReport
  };
})();