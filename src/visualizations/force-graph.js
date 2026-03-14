/* Force-directed knowledge web visualization */
const ForceGraph = (() => {

  const THESIS_COLORS = {
    "Theology Proper":       "#f5c518",
    "Epistemology":          "#4fa3e0",
    "Metaphysics":           "#a855f7",
    "Ethics":                "#4ade80",
    "Philosophy of Science": "#22d3ee",
    "Anthropology":          "#fb923c",
    "Internal Critique":     "#f87171",
    "_default":              "#94a3b8"
  };

  function color(thesis) {
    return THESIS_COLORS[thesis] || THESIS_COLORS["_default"];
  }

  function buildGraph(worldview) {
    const propThesis = {};
    worldview.theses.forEach(t => t.propositionIds.forEach(p => propThesis[p] = t.name));

    const nodes = worldview.propositions.map(p => ({
      id: p.id, text: p.text,
      thesis: propThesis[p.id] || "_default"
    }));

    const links = [];
    worldview.arguments.forEach(arg => {
      arg.premises.forEach(pid => {
        links.push({ source: pid, target: arg.conclusion, label: arg.label });
      });
    });

    const outDeg = {}, inDeg = {};
    nodes.forEach(n => { outDeg[n.id] = 0; inDeg[n.id] = 0; });
    links.forEach(l => {
      outDeg[l.source] = (outDeg[l.source] || 0) + 1;
      inDeg[l.target]  = (inDeg[l.target]  || 0) + 1;
    });

    nodes.forEach(n => { n.degree = (outDeg[n.id] || 0) + (inDeg[n.id] || 0); });
    return { nodes, links };
  }

  function render(container, worldview) {
    const W = container.clientWidth, H = container.clientHeight;
    const { nodes, links } = buildGraph(worldview);
    const theses = worldview.theses;

    const svg = d3.select(container).append("svg")
      .attr("width", W).attr("height", H);

    const defs = svg.append("defs");

    // Glow filter
    const glow = defs.append("filter").attr("id","fg-glow");
    glow.append("feGaussianBlur").attr("in","SourceGraphic").attr("stdDeviation","3").attr("result","blur");
    const fm = glow.append("feMerge");
    fm.append("feMergeNode").attr("in","blur");
    fm.append("feMergeNode").attr("in","SourceGraphic");

    // Arrow markers
    const thesisNames = [...new Set(nodes.map(n => n.thesis))];
    thesisNames.forEach(name => {
      const sid = name.replace(/[\s\/]/g,'-');
      defs.append("marker").attr("id",`fg-arr-${sid}`)
        .attr("viewBox","0 -4 8 8").attr("refX",20).attr("refY",0)
        .attr("markerWidth",5).attr("markerHeight",5).attr("orient","auto")
        .append("path").attr("d","M0,-4L8,0L0,4")
        .attr("fill", color(name)).attr("opacity",0.7);
    });

    const root = svg.append("g");
    svg.call(d3.zoom().scaleExtent([0.2,4]).on("zoom", e => root.attr("transform", e.transform)));

    // Vignette
    const vig = defs.append("radialGradient").attr("id","fg-vig").attr("cx","50%").attr("cy","50%").attr("r","65%");
    vig.append("stop").attr("offset","0%").attr("stop-color","transparent");
    vig.append("stop").attr("offset","100%").attr("stop-color","rgba(5,5,15,0.5)");

    svg.append("rect").attr("width",W).attr("height",H).attr("fill","url(#fg-vig)").attr("pointer-events","none");

    const hullG  = root.append("g");
    const linkG  = root.append("g");
    const nodeG  = root.append("g");
    const labelG = root.append("g");

    // Seed positions by thesis
    const thesisSeed = {};
    const n = theses.length;
    theses.forEach((t, i) => {
      const angle = (i / n) * 2 * Math.PI - Math.PI / 2;
      thesisSeed[t.name] = [
        W/2 + Math.cos(angle) * W*0.28,
        H/2 + Math.sin(angle) * H*0.28
      ];
    });

    nodes.forEach(node => {
      const seed = thesisSeed[node.thesis] || [W/2, H/2];
      node.x = seed[0] + (Math.random() - 0.5) * 80;
      node.y = seed[1] + (Math.random() - 0.5) * 80;
    });

    // Links
    const linkEl = linkG.selectAll("line").data(links).join("line")
      .attr("stroke", d => {
        const src = nodes.find(n => n.id === d.source);
        return src ? color(src.thesis) : "#555";
      })
      .attr("stroke-width", 1.5).attr("stroke-opacity", 0.3)
      .attr("marker-end", d => {
        const src = nodes.find(n => n.id === d.source);
        const thesis = src ? src.thesis : "_default";
        return `url(#fg-arr-${thesis.replace(/[\s\/]/g,'-')})`;
      });

    // Nodes
    const nodeEl = nodeG.selectAll("g").data(nodes).join("g")
      .style("cursor","pointer")
      .call(d3.drag()
        .on("start", (e,d) => { if(!e.active) sim.alphaTarget(0.3).restart(); d.fx=d.x; d.fy=d.y; })
        .on("drag",  (e,d) => { d.fx=e.x; d.fy=e.y; })
        .on("end",   (e,d) => { if(!e.active) sim.alphaTarget(0); d.fx=null; d.fy=null; }));

    nodeEl.append("circle")
      .attr("r", d => 5 + d.degree * 2.5)
      .attr("fill", d => color(d.thesis))
      .attr("fill-opacity", 0.9)
      .attr("stroke", d => color(d.thesis))
      .attr("stroke-width", 1.5).attr("stroke-opacity", 0.5)
      .attr("filter","url(#fg-glow)");

    // Tooltip
    const tip = App.tooltip;

    function showTip(d, x, y) {
      tip.innerHTML = `<div class="tip-domain">${d.thesis === '_default' ? 'Unassigned' : d.thesis}</div>${d.text}<div class="tip-meta">${d.degree} connection${d.degree !== 1 ? 's' : ''}</div>`;
      tip.style.display = "block";
      const W = window.innerWidth;
      tip.style.left = (x + 16 + 300 > W ? x - 316 : x + 16) + "px";
      tip.style.top  = (y + 10) + "px";
    }

    let touchHideTimer = null;

    nodeEl
      .on("mouseover", (evt, d) => {
        showTip(d, evt.pageX, evt.pageY);
        linkEl.attr("stroke-opacity", l => {
          const sid = typeof l.source === 'object' ? l.source.id : l.source;
          const tid = typeof l.target === 'object' ? l.target.id : l.target;
          return sid === d.id || tid === d.id ? 0.9 : 0.07;
        });
      })
      .on("mousemove", evt => {
        const W = window.innerWidth;
        tip.style.left = (evt.pageX + 16 + 300 > W ? evt.pageX - 316 : evt.pageX + 16) + "px";
        tip.style.top  = (evt.pageY + 10) + "px";
      })
      .on("mouseout", () => {
        tip.style.display = "none";
        linkEl.attr("stroke-opacity", 0.3);
      })
      .on("touchstart", (evt, d) => {
        if (touchHideTimer) clearTimeout(touchHideTimer);
        const touch = evt.touches[0];
        const W = window.innerWidth;
        // Position above the finger so it isn't hidden by the hand
        showTip(d, touch.pageX, touch.pageY - 120);
        touchHideTimer = setTimeout(() => { tip.style.display = "none"; }, 2500);
      });

    // Simulation
    const sim = d3.forceSimulation(nodes)
      .force("link",      d3.forceLink(links).id(d=>d.id).distance(120).strength(0.35))
      .force("charge",    d3.forceManyBody().strength(-480))
      .force("center",    d3.forceCenter(W/2, H/2).strength(0.05))
      .force("collision", d3.forceCollide().radius(d => 5 + d.degree*2.5 + 8));

    // Thesis labels (positioned at centroid)
    const labelEls = {};
    theses.forEach(t => {
      labelEls[t.name] = labelG.append("text")
        .attr("text-anchor","middle")
        .attr("font-family","system-ui,sans-serif")
        .attr("font-size","10px").attr("font-weight","600")
        .attr("letter-spacing","2px").attr("text-transform","uppercase")
        .attr("fill", color(t.name)).attr("opacity",0.7)
        .attr("pointer-events","none")
        .text(t.name.toUpperCase());
    });

    sim.on("tick", () => {
      linkEl
        .attr("x1", d => d.source.x).attr("y1", d => d.source.y)
        .attr("x2", d => d.target.x).attr("y2", d => d.target.y);
      nodeEl.attr("transform", d => `translate(${d.x},${d.y})`);

      // Hulls
      hullG.selectAll("path").remove();
      theses.forEach(t => {
        const pts = nodes.filter(n => n.thesis === t.name && n.x != null).map(n => [n.x, n.y]);
        if (pts.length >= 3) {
          const hull = d3.polygonHull(pts);
          if (hull) {
            const cx = d3.mean(hull, p => p[0]), cy = d3.mean(hull, p => p[1]);
            const exp = hull.map(p => [cx + (p[0]-cx)*1.3, cy + (p[1]-cy)*1.3]);
            hullG.append("path")
              .attr("d","M" + exp.map(p=>p.join(",")).join("L") + "Z")
              .attr("fill", color(t.name)).attr("fill-opacity",0.06)
              .attr("stroke", color(t.name)).attr("stroke-opacity",0.2)
              .attr("stroke-width",1.5).attr("stroke-dasharray","5,5")
              .attr("pointer-events","none");
          }
          // Label
          const minY = d3.min(pts, p => p[1]);
          const topPts = pts.filter(p => p[1] < minY + 60);
          const lx = d3.mean(topPts.length ? topPts : pts, p => p[0]);
          const ly = d3.min((topPts.length ? topPts : pts), p => p[1]) - 18;
          if (labelEls[t.name]) labelEls[t.name].attr("x", lx).attr("y", ly);
        }
      });
    });

    return {
      destroy() {
        sim.stop();
        svg.remove();
      }
    };
  }

  return { render };
})();
