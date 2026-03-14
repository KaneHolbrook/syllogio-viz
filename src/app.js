/* Syllogio Visualizer — main app controller */
const App = (() => {

  let activeWorldviewId = SYLLOGIO_DATA[0].id;
  let activeViz = 'force';
  let currentInstance = null;

  const VIZ_MODES = [
    { id: 'force', name: 'Knowledge Web',  desc: 'Force-directed argument graph' },
    { id: 'topo',  name: 'Topo Map',       desc: 'Elevation = argumentative centrality' },
    { id: 'chord', name: 'Chord Diagram',  desc: 'Cross-domain argument flow' }
  ];

  const RENDERERS = {
    force: ForceGraph,
    topo:  TopoMap,
    chord: ChordDiagram
  };

  // Public tooltip element — shared by all visualizations
  const tooltip = document.getElementById('tooltip');

  function worldview() {
    return SYLLOGIO_DATA.find(w => w.id === activeWorldviewId) || SYLLOGIO_DATA[0];
  }

  function render() {
    if (currentInstance) { currentInstance.destroy(); currentInstance = null; }
    const container = document.getElementById('canvas-container');
    // Clear any non-SVG leftovers
    Array.from(container.children).forEach(el => {
      if (el.id !== 'instructions') el.remove();
    });
    currentInstance = RENDERERS[activeViz].render(container, worldview());
    updateStats();
  }

  function updateStats() {
    const wv = worldview();
    document.getElementById('stat-props').textContent   = wv.propositions.length;
    document.getElementById('stat-args').textContent    = wv.arguments.length;
    document.getElementById('stat-theses').textContent  = wv.theses.length;
  }

  function buildUI() {
    // Worldview selector
    const sel = document.getElementById('worldview-select');
    SYLLOGIO_DATA.forEach(wv => {
      const opt = document.createElement('option');
      opt.value = wv.id;
      opt.textContent = wv.name;
      if (wv.id === activeWorldviewId) opt.selected = true;
      sel.appendChild(opt);
    });
    sel.addEventListener('change', e => {
      activeWorldviewId = e.target.value;
      render();
    });

    // Viz mode buttons
    const sidebar = document.getElementById('viz-buttons');
    VIZ_MODES.forEach(mode => {
      const btn = document.createElement('button');
      btn.className = 'viz-btn' + (mode.id === activeViz ? ' active' : '');
      btn.dataset.viz = mode.id;
      btn.innerHTML = `<span class="btn-name">${mode.name}</span><span class="btn-desc">${mode.desc}</span>`;
      btn.addEventListener('click', () => {
        if (activeViz === mode.id) return;
        activeViz = mode.id;
        document.querySelectorAll('.viz-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        render();
      });
      sidebar.appendChild(btn);
    });
  }

  function init() {
    buildUI();
    render();
    window.addEventListener('resize', () => render());

    const isTouch = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
    if (isTouch) {
      document.getElementById('instructions').textContent = 'Pinch to zoom · Drag to pan · Tap nodes for details';
    }
  }

  return { init, tooltip };
})();

document.addEventListener('DOMContentLoaded', App.init);
