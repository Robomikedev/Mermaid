window.MermaidApp = window.MermaidApp || {};

window.MermaidApp.CONSTANTS = {
  STORAGE_KEY: 'mermaid_visual_diagrams_v2',
  THEME_KEY: 'mermaid_theme_v1',

  SHAPE_DEFS: [
    {
      type: 'stadium',
      name: 'Start / End',
      shortMeaning: 'Terminator',
      fullDesc: 'Marks the starting trigger or final endpoint of a workflow, process, or decision tree.',
      example: 'e.g. "Start", "Order Received", "Done"',
      defaultW: 164, defaultH: 50, defaultFill: '#EDE9FE', defaultText: 'Start'
    },
    {
      type: 'rect',
      name: 'Process',
      shortMeaning: 'Action or step',
      fullDesc: 'Represents a standard task, action, operation, or calculation step in the flow.',
      example: 'e.g. "Send email", "Resize image", "Compute total"',
      defaultW: 184, defaultH: 62, defaultFill: '#D1FAE5', defaultText: 'Process Step'
    },
    {
      type: 'diamond',
      name: 'Decision',
      shortMeaning: 'Branch / If-Else',
      fullDesc: 'A yes/no question or multi-way condition that splits the flow into labeled branches.',
      example: 'e.g. "Approved?", "In stock?", "x > 0?"',
      defaultW: 164, defaultH: 94, defaultFill: '#FEF3C7', defaultText: 'Condition?'
    },
    {
      type: 'parallelogram',
      name: 'Input / Output',
      shortMeaning: 'Data in or out',
      fullDesc: 'Indicates user input, external files, readings, or a displayed output.',
      example: 'e.g. "Read CSV", "Enter login", "Export report"',
      defaultW: 184, defaultH: 58, defaultFill: '#DBEAFE', defaultText: 'Input / Output'
    },
    {
      type: 'subprocess',
      name: 'Subprocess',
      shortMeaning: 'Reusable routine',
      fullDesc: 'References a reusable sub-workflow, helper function, or grouped procedure.',
      example: 'e.g. "Auth Check", "Validate Payment"',
      defaultW: 184, defaultH: 62, defaultFill: '#FFEDD5', defaultText: 'Subprocess'
    },
    {
      type: 'cylinder',
      name: 'Storage',
      shortMeaning: 'Database / file',
      fullDesc: 'Represents persistent storage such as a database, file system, cache, or table.',
      example: 'e.g. "Users DB", "Local Cache", "Archive"',
      defaultW: 152, defaultH: 74, defaultFill: '#FCE7F3', defaultText: 'Storage'
    },
    {
      type: 'circle',
      name: 'Connector',
      shortMeaning: 'Junction / jump',
      fullDesc: 'Merges multiple paths cleanly or links distant sections of a larger flowchart.',
      example: 'e.g. "A", "Merge", "+"',
      defaultW: 66, defaultH: 66, defaultFill: '#FFFFFF', defaultText: 'A'
    }
  ],

  COLOR_SWATCHES: [
    { name: 'Yellow', light: '#FEF3C7', dark: '#3A3420' },
    { name: 'Green',  light: '#D1FAE5', dark: '#1F3328' },
    { name: 'Blue',   light: '#DBEAFE', dark: '#2A2D32' },
    { name: 'Pink',   light: '#FCE7F3', dark: '#36242E' },
    { name: 'Purple', light: '#EDE9FE', dark: '#2E2838' },
    { name: 'Orange', light: '#FFEDD5', dark: '#382B1E' },
    { name: 'Red',    light: '#FEE2E2', dark: '#3A2323' },
    { name: 'Neutral', light: '#FFFFFF', dark: '#242424' }
  ],

  // 18 items = clean 6x3 balanced grid (no orphan row)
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
    { code: 'sqrt(5)',     preview: 'sqrt(5)',     insert: 'sqrt(5)' },
    { code: 'root(3, 8)',  preview: 'root(3, 8)',  insert: 'root(3, 8)' },
    { code: 'frac(a, b)',  preview: 'frac(a, b)',  insert: 'frac(a, b)' },
    { code: '1/2',         preview: '1/2',         insert: '1/2' },
    { code: 'x^(n+1)',     preview: 'x^(n+1)',     insert: 'x^(n+1)' },
    { code: 'x_{i+1}',     preview: 'x_{i+1}',     insert: 'x_{i+1}' },
    { code: '\\phi, \\pi, \\Delta', preview: '\\phi, \\pi, \\Delta', insert: '\\phi' },
    { code: '+- <= >= !=', preview: '+- <= >= !=', insert: '+-' },
    { code: '**bold** *it*', preview: '**bold** *it*', insert: '**bold**' },
    { code: '$LaTeX$',     preview: '$\\sum_{i=1}^{n} i$', insert: '$\\sum_{i=1}^{n}$' }
  ],

  EDGE_MATH_SNIPPETS: ['\\phi = 20°', '\\Delta > 0', '<=', '>=', '!=', '+-', 'sqrt()', 'a/b'],

  EDGE_SYNTAX_EXAMPLES: [
    { code: '\\Delta > 0', preview: '\\Delta > 0', insert: '\\Delta > 0' },
    { code: '\\phi = 20°', preview: '\\phi = 20°', insert: '\\phi = 20°' },
    { code: 'x <= 10',     preview: 'x <= 10',     insert: 'x <= 10' },
    { code: 'a/b != 0',    preview: 'a/b != 0',    insert: 'a/b != 0' }
  ],

  SIMPLE_EXAMPLE: {
    title: 'Simple Flowchart',
    nodes: [
      { id: 'n1', type: 'stadium', x: 250, y: 40, w: 170, h: 52, text: 'Start', fill: '#EDE9FE', dashed: false, fontSize: 14, autoMath: true },
      { id: 'n2', type: 'diamond', x: 250, y: 140, w: 170, h: 96, text: 'Ready to go?', fill: '#FEF3C7', dashed: false, fontSize: 13, autoMath: true },
      { id: 'n3', type: 'rect', x: 90, y: 300, w: 185, h: 64, text: 'Proceed to Next Step', fill: '#D1FAE5', dashed: false, fontSize: 13, autoMath: true },
      { id: 'n4', type: 'rect', x: 395, y: 300, w: 185, h: 64, text: 'Review & Adjust', fill: '#FFEDD5', dashed: false, fontSize: 13, autoMath: true }
    ],
    edges: [
      { id: 'e1', from: 'n1', to: 'n2', label: '', route: 'curved', dashed: false, arrow: 'end', sourcePort: 'bottom', targetPort: 'top' },
      { id: 'e2', from: 'n2', to: 'n3', label: 'Yes', route: 'curved', dashed: false, arrow: 'end', sourcePort: 'left', targetPort: 'top' },
      { id: 'e3', from: 'n2', to: 'n4', label: 'No', route: 'curved', dashed: false, arrow: 'end', sourcePort: 'right', targetPort: 'top' }
    ]
  }
};