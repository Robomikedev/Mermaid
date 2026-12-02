window.MermaidApp = window.MermaidApp || {};

window.MermaidApp.CONSTANTS = {
  STORAGE_KEY: 'mermaid_visual_diagrams_v2',
  THEME_KEY: 'mermaid_theme_v1',

  SHAPE_DEFS: [
    // Standard Flow Shapes
    {
      type: 'stadium',
      group: 'flow',
      name: 'Start / End',
      shortMeaning: 'Terminator',
      fullDesc: 'Marks the starting goal, trigger, or final answer/endpoint of a workflow.',
      example: 'e.g. "Find Diametral Pitch", "Done"',
      defaultW: 168, defaultH: 52, defaultFill: '#EDE9FE', defaultText: 'Start'
    },
    {
      type: 'rect',
      group: 'flow',
      name: 'Process',
      shortMeaning: 'Action or step',
      fullDesc: 'Represents a standard task, action, operation, or manual step in the flow.',
      example: 'e.g. "Send email", "Convert units"',
      defaultW: 184, defaultH: 62, defaultFill: '#D1FAE5', defaultText: 'Process Step'
    },
    {
      type: 'diamond',
      group: 'flow',
      name: 'Decision',
      shortMeaning: 'Branch / Condition',
      fullDesc: 'Evaluates a condition or asks a branching question. Supports automatic edge conditions.',
      example: 'e.g. "Pressure angle?", "x > 0?"',
      defaultW: 168, defaultH: 96, defaultFill: '#FEF3C7', defaultText: 'Condition?'
    },
    {
      type: 'parallelogram',
      group: 'flow',
      name: 'Input / Ask',
      shortMeaning: 'Prompt for values',
      fullDesc: 'Prompts the user for known values (or marks them as missing) during interactive Solve/Trace.',
      example: 'e.g. "Enter D and T", "Read CSV"',
      defaultW: 188, defaultH: 60, defaultFill: '#DBEAFE', defaultText: 'Input / Ask'
    },
    {
      type: 'subprocess',
      group: 'flow',
      name: 'Subprocess',
      shortMeaning: 'Reusable routine',
      fullDesc: 'References a reusable sub-workflow, helper check, or grouped procedure.',
      example: 'e.g. "Verify Units", "Auth Check"',
      defaultW: 184, defaultH: 62, defaultFill: '#FFEDD5', defaultText: 'Subprocess'
    },
    {
      type: 'cylinder',
      group: 'flow',
      name: 'Storage',
      shortMeaning: 'Table / database',
      fullDesc: 'Represents persistent storage, reference tables, constants, or databases.',
      example: 'e.g. "Standard Table", "Users DB"',
      defaultW: 154, defaultH: 74, defaultFill: '#FCE7F3', defaultText: 'Storage'
    },
    {
      type: 'circle',
      group: 'flow',
      name: 'Connector',
      shortMeaning: 'Junction / merge',
      fullDesc: 'Merges multiple branches cleanly or links distant sections of a diagram.',
      example: 'e.g. "A", "Merge"',
      defaultW: 66, defaultH: 66, defaultFill: '#FFFFFF', defaultText: 'A'
    },

    // Thought-Process & Solver Shapes
    {
      type: 'formula',
      group: 'logic',
      name: 'Formula / Compute',
      shortMeaning: 'Evaluate equation',
      fullDesc: 'Computes an output variable from an expression using known values, shows substitution, and stores the result.',
      example: 'e.g. "y = a / b", "P_d = T / D"',
      defaultW: 204, defaultH: 68, defaultFill: '#D1FAE5', defaultText: 'y = a / b'
    },
    {
      type: 'gate_and',
      group: 'logic',
      name: 'AND Gate',
      shortMeaning: 'Requires ALL inputs',
      fullDesc: 'Passes (Yes) only if ALL required variables are known; otherwise takes the Missing/No fallback branch.',
      example: 'e.g. "Have D AND T?"',
      defaultW: 172, defaultH: 68, defaultFill: '#FEF3C7', defaultText: 'Have A & B?'
    },
    {
      type: 'gate_or',
      group: 'logic',
      name: 'OR Gate',
      shortMeaning: 'ANY option / fallback',
      fullDesc: 'Passes if ANY listed variable is known, or lets you pick which available alternate formula to try.',
      example: 'e.g. "Have a OR b?"',
      defaultW: 172, defaultH: 68, defaultFill: '#FFEDD5', defaultText: 'Any Known?'
    },
    {
      type: 'note',
      group: 'logic',
      name: 'Concept / Note',
      shortMeaning: 'Reasoning / definition',
      fullDesc: 'Explains a core concept, physical meaning, assumption, or thought-process rationale.',
      example: 'e.g. "Concept: ratio of teeth to diameter"',
      defaultW: 210, defaultH: 72, defaultFill: '#FFFFFF', defaultText: 'Concept / Note'
    }
  ],

  EDGE_KINDS: [
    { kind: 'flow',       name: 'Standard',     short: 'Flow',     desc: 'Regular sequential step' },
    { kind: 'yes',        name: 'Yes / Have',   short: 'Yes ✓',    desc: 'Condition true or required values present' },
    { kind: 'no',         name: 'No / Missing', short: 'No ✕',     desc: 'Condition false or missing values' },
    { kind: 'fallback',   name: 'Fallback',     short: 'Alt ⇢',    desc: 'Alternative formula / try-next path' },
    { kind: 'dependency', name: 'Requires',     short: 'Req ◇',    desc: 'Sub-goal or dependency link' }
  ],

  COLOR_SWATCHES: [
    { name: 'Yellow',  light: '#FEF3C7', dark: '#3A3420' },
    { name: 'Green',   light: '#D1FAE5', dark: '#1F3328' },
    { name: 'Blue',    light: '#DBEAFE', dark: '#2A2D32' },
    { name: 'Pink',    light: '#FCE7F3', dark: '#36242E' },
    { name: 'Purple',  light: '#EDE9FE', dark: '#2E2838' },
    { name: 'Orange',  light: '#FFEDD5', dark: '#382B1E' },
    { name: 'Red',     light: '#FEE2E2', dark: '#3A2323' },
    { name: 'Neutral', light: '#FFFFFF', dark: '#242424' }
  ],

  MATH_SNIPPETS: [
    { label: '√x', insert: 'sqrt()' },
    { label: 'a/b', insert: 'frac(a, b)' },
    { label: 'x²', insert: '^2' },
    { label: 'xₙ', insert: '_n' },
    { label: '±', insert: '+-' },
    { label: '×', insert: '\\times' },
    { label: '≤', insert: '<=' },
    { label: '≥', insert: '>=' },
    { label: '≠', insert: '!=' },
    { label: '≈', insert: '~=' },
    { label: '°', insert: '°' },
    { label: '∞', insert: '\\infty' },
    { label: 'π', insert: '\\pi' },
    { label: 'φ', insert: '\\phi' },
    { label: 'θ', insert: '\\theta' },
    { label: 'Δ', insert: '\\Delta' },
    { label: '∑', insert: '$\\sum_{i=1}^{n}$' },
    { label: '∫', insert: '$\\int_{a}^{b}$' }
  ],

  SYNTAX_EXAMPLES: [
    { code: 'sqrt(5)',              preview: 'sqrt(5)',              insert: 'sqrt(5)' },
    { code: 'root(3, 8)',           preview: 'root(3, 8)',           insert: 'root(3, 8)' },
    { code: 'frac(a, b)',           preview: 'frac(a, b)',           insert: 'frac(a, b)' },
    { code: '1/2',                  preview: '1/2',                  insert: '1/2' },
    { code: 'x^(n+1)',              preview: 'x^(n+1)',              insert: 'x^(n+1)' },
    { code: 'x_{i+1}',              preview: 'x_{i+1}',              insert: 'x_{i+1}' },
    { code: '\\phi, \\pi, \\Delta', preview: '\\phi, \\pi, \\Delta', insert: '\\phi' },
    { code: '+- <= >= !=',          preview: '+- <= >= !=',          insert: '+-' },
    { code: '**bold** *it*',        preview: '**bold** *it*',        insert: '**bold**' },
    { code: '$LaTeX$',              preview: '$\\sum_{i=1}^{n} i$',  insert: '$\\sum_{i=1}^{n}$' }
  ],

  EDGE_MATH_SNIPPETS: ['\\phi = 20°', '\\Delta > 0', '<=', '>=', '!=', '+-', 'sqrt()', 'a/b'],

  EDGE_SYNTAX_EXAMPLES: [
    { code: '\\Delta > 0', preview: '\\Delta > 0', insert: '\\Delta > 0' },
    { code: '\\phi = 20°', preview: '\\phi = 20°', insert: '\\phi = 20°' },
    { code: 'x <= 10',     preview: 'x <= 10',     insert: 'x <= 10' },
    { code: 'a/b != 0',    preview: 'a/b != 0',    insert: 'a/b != 0' }
  ],

  AI_SCHEMA_PROMPT: `Generate a valid Mermaid Studio Solver JSON object (no markdown fences if pasting, or raw JSON) following this schema:
{
  "title": "Short Problem Solver Title",
  "autoLayout": true,
  "variables": {
    "varName": { "label": "Human Name", "unit": "optional unit" }
  },
  "nodes": [
    {
      "id": "n1",
      "type": "stadium | note | parallelogram | gate_and | gate_or | diamond | formula | rect | subprocess | cylinder | circle",
      "text": "Display text (supports auto-math like sqrt(5), x^2, a/b, \\\\phi, **bold**)",
      "logic": {
        "inputs": [
          { "var": "x", "label": "Label", "unit": "m", "choices": ["opt1", "opt2"] }
        ],
        "requires": ["x", "y"],
        "anyOf": ["a", "b"],
        "target": "resultVar",
        "expr": "x / y",
        "unit": "unit"
      }
    }
  ],
  "edges": [
    {
      "from": "n1",
      "to": "n2",
      "label": "Visible label",
      "kind": "flow | yes | no | fallback | dependency",
      "condition": "optional expr: has(x, y) | missing(x) | any(a, b) | phi == 20 | system == \"Stub\" | else"
    }
  ]
}
Rules:
- Omit x/y/w/h (autoLayout will size and arrange nodes cleanly).
- Use "note" for concept explanations, "parallelogram" with logic.inputs to ask the user for values (users can mark any value Missing), "gate_and" with logic.requires to verify all needed variables exist, "gate_or" with logic.anyOf for alternate formula paths, "diamond" for conditional branching, and "formula" with logic.target + logic.expr to compute and store results.
- Supported expr functions: sqrt, cbrt, abs, sin, cos, tan, sind, cosd, tand, asin, acos, atan, asind, acosd, atand, log, log10, ln, exp, pow, min, max, round, pi, e, has(...), any(...), missing(...).`,

  SIMPLE_EXAMPLE: {
    title: 'Simple Flowchart',
    nodes: [
      { id: 'n1', type: 'stadium', x: 250, y: 40, w: 170, h: 52, text: 'Start', fill: '#EDE9FE', dashed: false, fontSize: 14, autoMath: true },
      { id: 'n2', type: 'diamond', x: 250, y: 140, w: 170, h: 96, text: 'Ready to go?', fill: '#FEF3C7', dashed: false, fontSize: 13, autoMath: true },
      { id: 'n3', type: 'rect', x: 90, y: 300, w: 185, h: 64, text: 'Proceed to Next Step', fill: '#D1FAE5', dashed: false, fontSize: 13, autoMath: true },
      { id: 'n4', type: 'rect', x: 395, y: 300, w: 185, h: 64, text: 'Review & Adjust', fill: '#FFEDD5', dashed: false, fontSize: 13, autoMath: true }
    ],
    edges: [
      { id: 'e1', from: 'n1', to: 'n2', label: '', kind: 'flow', route: 'curved', dashed: false, arrow: 'end', sourcePort: 'bottom', targetPort: 'top' },
      { id: 'e2', from: 'n2', to: 'n3', label: 'Yes', kind: 'yes', route: 'curved', dashed: false, arrow: 'end', sourcePort: 'left', targetPort: 'top' },
      { id: 'e3', from: 'n2', to: 'n4', label: 'No', kind: 'no', route: 'curved', dashed: false, arrow: 'end', sourcePort: 'right', targetPort: 'top' }
    ]
  }
};