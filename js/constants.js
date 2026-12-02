window.MermaidApp = window.MermaidApp || {};

(function () {
  const SAMPLES = [
    {
      id: 'sample-simple',
      tag: 'Basic',
      title: 'Simple Flowchart',
      desc: 'Start, yes/no decision, and two outcomes.',
      autoLayout: false,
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
    },
    {
      id: 'sample-ohms-law',
      tag: 'Fallback',
      title: "Ohm's Law Multi-Path Solver",
      desc: 'Asks for I & R; if missing, falls back to Power formulas.',
      autoLayout: true,
      variables: {
        I: { label: 'Current', unit: 'A' },
        R: { label: 'Resistance', unit: 'Ω' },
        P: { label: 'Power', unit: 'W' },
        V: { label: 'Voltage', unit: 'V' }
      },
      nodes: [
        { id: 'o1', type: 'note', text: '**Goal: Find Voltage (V)**\nTries V = I·R first, then Power fallbacks if a value is missing.' },
        { id: 'o2', type: 'parallelogram', text: 'Enter Current (I) & Resistance (R)', logic: {
          inputs: [
            { var: 'I', label: 'Current', unit: 'A' },
            { var: 'R', label: 'Resistance', unit: 'Ω' }
          ]
        }},
        { id: 'o3', type: 'gate_and', text: 'Have I & R?', logic: { requires: ['I', 'R'] } },
        { id: 'o4', type: 'formula', text: 'V = I * R', logic: { target: 'V', expr: 'I * R', unit: 'V' } },
        { id: 'o5', type: 'parallelogram', text: 'Missing I or R.\nEnter Power (P) if known', logic: {
          inputs: [{ var: 'P', label: 'Power', unit: 'W' }]
        }},
        { id: 'o6', type: 'gate_and', text: 'Have P & I?', logic: { requires: ['P', 'I'] } },
        { id: 'o7', type: 'formula', text: 'V = P / I', logic: { target: 'V', expr: 'P / I', unit: 'V' } },
        { id: 'o8', type: 'gate_and', text: 'Have P & R?', logic: { requires: ['P', 'R'] } },
        { id: 'o9', type: 'formula', text: 'V = sqrt(P * R)', logic: { target: 'V', expr: 'sqrt(P * R)', unit: 'V' } },
        { id: 'o10', type: 'stadium', text: 'Voltage Solved!', fill: '#D1FAE5' },
        { id: 'o11', type: 'stadium', text: 'Insufficient Data\nNeed any 2 of {I, R, P}', fill: '#FEE2E2' }
      ],
      edges: [
        { from: 'o1', to: 'o2', kind: 'flow' },
        { from: 'o2', to: 'o3', kind: 'flow' },
        { from: 'o3', to: 'o4', label: 'Yes', kind: 'yes' },
        { from: 'o3', to: 'o5', label: 'Missing', kind: 'no' },
        { from: 'o5', to: 'o6', kind: 'flow' },
        { from: 'o6', to: 'o7', label: 'Yes', kind: 'yes' },
        { from: 'o6', to: 'o8', label: 'Try P & R', kind: 'fallback' },
        { from: 'o8', to: 'o9', label: 'Yes', kind: 'yes' },
        { from: 'o8', to: 'o11', label: 'Missing', kind: 'no' },
        { from: 'o4', to: 'o10', kind: 'flow' },
        { from: 'o7', to: 'o10', kind: 'flow' },
        { from: 'o9', to: 'o10', kind: 'flow' }
      ]
    },
    {
      id: 'sample-quadratic',
      tag: 'Math',
      title: 'Quadratic Equation Solver',
      desc: 'Discriminant branching, linear fallback (a = 0) & roots.',
      autoLayout: true,
      variables: {
        a: { label: 'Coeff a' }, b: { label: 'Coeff b' }, c: { label: 'Coeff c' },
        D: { label: 'Discriminant' }, x: { label: 'Root x' }, x1: { label: 'Root 1' }, x2: { label: 'Root 2' }
      },
      nodes: [
        { id: 'q1', type: 'note', text: '**Solve** ax^2 + bx + c = 0\nChecks a = 0 first, then branches by \\Delta = b^2 - 4ac' },
        { id: 'q2', type: 'parallelogram', text: 'Enter a, b, c', logic: {
          inputs: [
            { var: 'a', label: 'Coefficient a' },
            { var: 'b', label: 'Coefficient b' },
            { var: 'c', label: 'Coefficient c' }
          ]
        }},
        { id: 'q3', type: 'gate_and', text: 'Have a, b, c?', logic: { requires: ['a', 'b', 'c'] } },
        { id: 'q4', type: 'diamond', text: 'Is a = 0?' },
        { id: 'q5', type: 'formula', text: 'Linear Root\nx = -c / b', logic: { target: 'x', expr: '-c / b' } },
        { id: 'q6', type: 'formula', text: '\\Delta = b^2 - 4ac', logic: { target: 'D', expr: 'b^2 - 4*a*c' } },
        { id: 'q7', type: 'diamond', text: 'Sign of \\Delta?' },
        { id: 'q8', type: 'formula', text: 'x_1 = (-b + sqrt(\\Delta)) / (2a)', logic: { target: 'x1', expr: '(-b + sqrt(D)) / (2*a)' } },
        { id: 'q9', type: 'formula', text: 'x_2 = (-b - sqrt(\\Delta)) / (2a)', logic: { target: 'x2', expr: '(-b - sqrt(D)) / (2*a)' } },
        { id: 'q10', type: 'formula', text: 'Repeated Root\nx = -b / (2a)', logic: { target: 'x', expr: '-b / (2*a)' } },
        { id: 'q11', type: 'stadium', text: 'Complex Roots\n(\\Delta < 0, no real roots)', fill: '#FCE7F3' },
        { id: 'q12', type: 'stadium', text: 'Real Solution Found', fill: '#D1FAE5' },
        { id: 'q13', type: 'stadium', text: 'Missing Coefficients', fill: '#FEE2E2' }
      ],
      edges: [
        { from: 'q1', to: 'q2', kind: 'flow' },
        { from: 'q2', to: 'q3', kind: 'flow' },
        { from: 'q3', to: 'q4', label: 'Yes', kind: 'yes' },
        { from: 'q3', to: 'q13', label: 'Missing', kind: 'no' },
        { from: 'q4', to: 'q5', label: 'a = 0', kind: 'fallback', condition: 'a == 0' },
        { from: 'q4', to: 'q6', label: 'a != 0', kind: 'yes', condition: 'else' },
        { from: 'q5', to: 'q12', kind: 'flow' },
        { from: 'q6', to: 'q7', kind: 'flow' },
        { from: 'q7', to: 'q8', label: '\\Delta > 0', kind: 'yes', condition: 'D > 0' },
        { from: 'q8', to: 'q9', kind: 'flow' },
        { from: 'q9', to: 'q12', kind: 'flow' },
        { from: 'q7', to: 'q10', label: '\\Delta = 0', kind: 'flow', condition: 'D == 0' },
        { from: 'q10', to: 'q12', kind: 'flow' },
        { from: 'q7', to: 'q11', label: '\\Delta < 0', kind: 'no', condition: 'else' }
      ]
    },
    {
      id: 'sample-order',
      tag: 'Choices',
      title: 'Order Total & Shipping',
      desc: 'Multiple-choice selector, bulk discount & shipping math.',
      autoLayout: true,
      variables: {
        price: { label: 'Unit Price', unit: '$' },
        qty: { label: 'Quantity', unit: 'pcs' },
        ship: { label: 'Shipping' },
        subtotal: { label: 'Subtotal', unit: '$' },
        net: { label: 'After Discount', unit: '$' },
        total: { label: 'Final Total', unit: '$' }
      },
      nodes: [
        { id: 'c1', type: 'parallelogram', text: 'Enter Order Details', logic: {
          inputs: [
            { var: 'price', label: 'Unit Price', unit: '$' },
            { var: 'qty', label: 'Quantity', unit: 'pcs' },
            { var: 'ship', label: 'Shipping', choices: ['Standard', 'Express', 'Pickup'] }
          ]
        }},
        { id: 'c2', type: 'gate_and', text: 'Have Price & Qty?', logic: { requires: ['price', 'qty'] } },
        { id: 'c3', type: 'formula', text: 'subtotal = price * qty', logic: { target: 'subtotal', expr: 'price * qty', unit: '$' } },
        { id: 'c4', type: 'diamond', text: 'Subtotal >= $100?' },
        { id: 'c5', type: 'formula', text: '10% Bulk Discount\nnet = subtotal * 0.9', logic: { target: 'net', expr: 'subtotal * 0.9', unit: '$' } },
        { id: 'c6', type: 'formula', text: 'Regular Price\nnet = subtotal', logic: { target: 'net', expr: 'subtotal', unit: '$' } },
        { id: 'c7', type: 'diamond', text: 'Shipping Method?' },
        { id: 'c8', type: 'formula', text: 'Express (+$15)\ntotal = net + 15', logic: { target: 'total', expr: 'net + 15', unit: '$' } },
        { id: 'c9', type: 'formula', text: 'Standard (+$5)\ntotal = net + 5', logic: { target: 'total', expr: 'net + 5', unit: '$' } },
        { id: 'c10', type: 'formula', text: 'Free Pickup\ntotal = net', logic: { target: 'total', expr: 'net', unit: '$' } },
        { id: 'c11', type: 'stadium', text: 'Checkout Ready', fill: '#D1FAE5' },
        { id: 'c12', type: 'stadium', text: 'Enter Price & Qty First', fill: '#FEE2E2' }
      ],
      edges: [
        { from: 'c1', to: 'c2', kind: 'flow' },
        { from: 'c2', to: 'c3', label: 'Yes', kind: 'yes' },
        { from: 'c2', to: 'c12', label: 'Missing', kind: 'no' },
        { from: 'c3', to: 'c4', kind: 'flow' },
        { from: 'c4', to: 'c5', label: '>= $100', kind: 'yes', condition: 'subtotal >= 100' },
        { from: 'c4', to: 'c6', label: '< $100', kind: 'no', condition: 'else' },
        { from: 'c5', to: 'c7', kind: 'flow' },
        { from: 'c6', to: 'c7', kind: 'flow' },
        { from: 'c7', to: 'c8', label: 'Express', kind: 'flow', condition: 'ship == "Express"' },
        { from: 'c7', to: 'c9', label: 'Standard', kind: 'flow', condition: 'ship == "Standard"' },
        { from: 'c7', to: 'c10', label: 'Pickup', kind: 'yes', condition: 'else' },
        { from: 'c8', to: 'c11', kind: 'flow' },
        { from: 'c9', to: 'c11', kind: 'flow' },
        { from: 'c10', to: 'c11', kind: 'flow' }
      ]
    },
    {
      id: 'sample-diagnostics',
      tag: 'Debug',
      title: 'Error Catcher Sandbox',
      desc: 'Intentional syntax, missing-var & routing errors to test diagnostics.',
      autoLayout: true,
      nodes: [
        { id: 'd1', type: 'parallelogram', text: 'Enter x & y', logic: {
          inputs: [
            { var: 'x', label: 'Value x' },
            { var: 'y', label: 'Value y' }
          ]
        }},
        { id: 'd2', type: 'gate_and', text: 'Check x & y', logic: { requires: ['x', 'y'] } },
        { id: 'd3', type: 'formula', text: 'Broken Syntax\nz = x / * y', logic: { target: 'z', expr: 'x / * y' } },
        { id: 'd4', type: 'formula', text: 'Undeclared Var\nw = x + mysteryVar', logic: { target: 'w', expr: 'x + mysteryVar' } },
        { id: 'd5', type: 'rect', text: 'Orphan Unreachable Box', fill: '#FEE2E2' }
      ],
      edges: [
        { from: 'd1', to: 'd2', kind: 'flow' },
        { from: 'd2', to: 'd3', label: 'Yes', kind: 'yes' },
        { from: 'd3', to: 'd4', label: 'Bad cond', kind: 'flow', condition: 'x ====' }
      ]
    }
  ];

  window.MermaidApp.CONSTANTS = {
    STORAGE_KEY: 'mermaid_visual_diagrams_v2',
    THEME_KEY: 'mermaid_theme_v1',

    SHAPE_DEFS: [
      {
        type: 'stadium', group: 'flow', name: 'Start / End', shortMeaning: 'Terminator',
        fullDesc: 'Marks the starting goal, trigger, or final answer/endpoint of a workflow.',
        example: 'e.g. "Find Voltage", "Done"',
        defaultW: 168, defaultH: 52, defaultFill: '#EDE9FE', defaultText: 'Start'
      },
      {
        type: 'rect', group: 'flow', name: 'Process', shortMeaning: 'Action or step',
        fullDesc: 'Represents a standard task, action, operation, or manual step in the flow.',
        example: 'e.g. "Send email", "Convert units"',
        defaultW: 184, defaultH: 62, defaultFill: '#D1FAE5', defaultText: 'Process Step'
      },
      {
        type: 'diamond', group: 'flow', name: 'Decision', shortMeaning: 'Branch / Condition',
        fullDesc: 'Evaluates a condition or asks a branching question. Supports automatic edge conditions.',
        example: 'e.g. "Subtotal >= 100?", "x > 0?"',
        defaultW: 168, defaultH: 96, defaultFill: '#FEF3C7', defaultText: 'Condition?'
      },
      {
        type: 'parallelogram', group: 'flow', name: 'Input / Ask', shortMeaning: 'Prompt for values',
        fullDesc: 'Prompts the user for known values (or marks them as missing) during interactive Solve/Trace.',
        example: 'e.g. "Enter I and R", "Read CSV"',
        defaultW: 188, defaultH: 60, defaultFill: '#DBEAFE', defaultText: 'Input / Ask'
      },
      {
        type: 'subprocess', group: 'flow', name: 'Subprocess', shortMeaning: 'Reusable routine',
        fullDesc: 'References a reusable sub-workflow, helper check, or grouped procedure.',
        example: 'e.g. "Verify Units", "Auth Check"',
        defaultW: 184, defaultH: 62, defaultFill: '#FFEDD5', defaultText: 'Subprocess'
      },
      {
        type: 'cylinder', group: 'flow', name: 'Storage', shortMeaning: 'Table / database',
        fullDesc: 'Represents persistent storage, reference tables, constants, or databases.',
        example: 'e.g. "Standard Table", "Users DB"',
        defaultW: 154, defaultH: 74, defaultFill: '#FCE7F3', defaultText: 'Storage'
      },
      {
        type: 'circle', group: 'flow', name: 'Connector', shortMeaning: 'Junction / merge',
        fullDesc: 'Merges multiple branches cleanly or links distant sections of a diagram.',
        example: 'e.g. "A", "Merge"',
        defaultW: 66, defaultH: 66, defaultFill: '#FFFFFF', defaultText: 'A'
      },
      {
        type: 'formula', group: 'logic', name: 'Formula / Compute', shortMeaning: 'Evaluate equation',
        fullDesc: 'Computes an output variable from an expression using known values, shows substitution, and stores the result.',
        example: 'e.g. "y = a / b", "V = I * R"',
        defaultW: 204, defaultH: 68, defaultFill: '#D1FAE5', defaultText: 'y = a / b'
      },
      {
        type: 'gate_and', group: 'logic', name: 'AND Gate', shortMeaning: 'Requires ALL inputs',
        fullDesc: 'Passes (Yes) only if ALL required variables are known; otherwise takes the Missing/No fallback branch.',
        example: 'e.g. "Have I & R?"',
        defaultW: 172, defaultH: 68, defaultFill: '#FEF3C7', defaultText: 'Have A & B?'
      },
      {
        type: 'gate_or', group: 'logic', name: 'OR Gate', shortMeaning: 'ANY option / fallback',
        fullDesc: 'Passes if ANY listed variable is known, or lets you pick which available alternate formula to try.',
        example: 'e.g. "Have a OR b?"',
        defaultW: 172, defaultH: 68, defaultFill: '#FFEDD5', defaultText: 'Any Known?'
      },
      {
        type: 'note', group: 'logic', name: 'Concept / Note', shortMeaning: 'Reasoning / definition',
        fullDesc: 'Explains a core concept, physical meaning, assumption, or thought-process rationale.',
        example: 'e.g. "Goal & strategy note"',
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

    AI_SCHEMA_PROMPT: `Generate a valid Mermaid Studio Solver JSON object (raw JSON) following this schema:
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
      "condition": "optional expr: has(x, y) | missing(x) | any(a, b) | phi == 20 | system == \\"Stub\\" | else"
    }
  ]
}`,

    SAMPLES,
    SIMPLE_EXAMPLE: SAMPLES[0]
  };
})();