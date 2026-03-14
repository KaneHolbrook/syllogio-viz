/* Topographic map visualization — argument density as terrain elevation */
const TopoMap = (() => {

  const THESIS_COLORS = {
    "Theology Proper":       "#e8a800",
    "Epistemology":          "#2e86c1",
    "Metaphysics":           "#8e44ad",
    "Ethics":                "#27ae60",
    "Philosophy of Science": "#16a085",
    "Anthropology":          "#d35400",
    "Internal Critique":     "#c0392b",
    "_default":              "#607d8b"
  };

  function color(thesis) { return THESIS_COLORS[thesis] || THESIS_COLORS["_default"]; }

  const terrainColor = d3.scaleLinear()
    .domain([0, 0.12, 0.30, 0.52, 0.72, 0.88, 1.0])
    .range(["#d4c9a8","#c4b88a","#b0a070","#8c7548","#654e28","#40280e","#f2ece0"])
    .clamp(true);

  function render(container, worldview) {
    const W = container.clientWidth, H = container.clientHeight;

    // Build node list
    const propThesis = {};
    worldview.theses.forEach(t => t.propositionIds.forEach(p => propThesis[p] = t.name));
    const thesisSeed = {};
    const n = worldview.theses.length;
    worldview.theses.forEach((t, i) => {
      const angle = (i / n) * 2 * Math.PI - Math.PI / 2;
      thesisSeed[t.name] = [0.5 + Math.cos(angle) * 0.28, 0.5 + Math.sin(angle) * 0.28];
    });

    const nodes = worldview.propositions.map(p => {
      const thesis = propThesis[p.id] || "_default";
      const seed = thesisSeed[thesis] || [0.5, 0.5];
      return { id: p.id, text: p.text, thesis,
        x: seed[0]*W + (Math.random()-0.5)*90,
        y: seed[1]*H + (Math.random()-0.5)*90 };
    });

    const nodeById = {};
    nodes.forEach(n => nodeById[n.id] = n);

    const simLinks = [];
    worldview.arguments.forEach(arg => {
      arg.premises.forEach(p => simLinks.push({ source: p, target: arg.conclusion }));
    });

    const outDeg = {}, inDeg = {};
    nodes.forEach(n => { outDeg[n.id]=0; inDeg[n.id]=0; });
    worldview.arguments.forEach(a => {
      a.premises.forEach(p => { outDeg[p]=(outDeg[p]||0)+1; });
      inDeg[a.conclusion] = (inDeg[a.conclusion]||0)+1;
    });

    function elevOf(id) { return (outDeg[id]||0)*2.4 + (inDeg[id]||0)*0.7 + 0.4; }

    // Settle simulation
    const sim = d3.forceSimulation(nodes)
      .force("link",      d3.forceLink(simLinks).id(d=>d.id).distance(95).strength(0.28))
      .force("charge",    d3.forceManyBody().strength(-400))
      .force("collision", d3.forceCollide().radius(32))
      .stop();
    for (let i=0; i<350; i++) sim.tick();
    nodes.forEach(n => { n.x = Math.max(60,Math.min(W-60,n.x)); n.y = Math.max(60,Math.min(H-60,n.y)); });

    // Heightmap
    const GW = 260, GH = Math.round(260*H/W);
    const sigma2 = Math.pow(GW*0.10,2);
    const grid = new Float64Array(GW*GH);
    for (let j=0; j<GH; j++) {
      for (let i=0; i<GW; i++) {
        let v=0;
        nodes.forEach(nd => {
          const nx=nd.x/W*GW, ny=nd.y/H*GH;
          const dx=i-nx, dy=j-ny;
          v += elevOf(nd.id) * Math.exp(-(dx*dx+dy*dy)/(2*sigma2));
        });
        grid[j*GW+i]=v;
      }
    }

    const vMin=d3.min(grid), vMax=d3.max(grid);
    const norm = v => (v-vMin)/(vMax-vMin);
    const thresholds = d3.range(vMin, vMax, (vMax-vMin)/24);
    const contours = d3.contours().size([GW,GH]).thresholds(thresholds)(grid);
    const majorC = contours.filter((_,i)=>i%6===0);
    const minorC = contours.filter((_,i)=>i%6!==0);

    const proj = d3.geoTransform({ point: function(x,y){ this.stream.point(x*W/GW, y*H/GH); }});
    const pathGen = d3.geoPath(proj);

    // SVG
    const svg = d3.select(container).append("svg").attr("width",W).attr("height",H);
    const defs = svg.append("defs");

    const vig = defs.append("radialGradient").attr("id","tm-vig").attr("cx","50%").attr("cy","50%").attr("r","68%");
    vig.append("stop").attr("offset","0%").attr("stop-color","transparent");
    vig.append("stop").attr("offset","100%").attr("stop-color","rgba(25,12,4,0.4)");

    defs.append("marker").attr("id","tm-arr")
      .attr("viewBox","0 -3 6 6").attr("refX",10).attr("refY",0)
      .attr("markerWidth",4).attr("markerHeight",4).attr("orient","auto")
      .append("path").attr("d","M0,-3L6,0L0,3").attr("fill","rgba(60,35,10,0.35)");

    const legGrad = defs.append("linearGradient").attr("id","tm-leg-grad").attr("x1","0").attr("y1","1").attr("x2","0").attr("y2","0");
    for (let i=0;i<=20;i++) legGrad.append("stop").attr("offset",`${i*5}%`).attr("stop-color",terrainColor(i/20));

    const root = svg.append("g");
    svg.call(d3.zoom().scaleExtent([0.4,5]).on("zoom", e => root.attr("transform", e.transform)));

    root.append("rect").attr("width",W).attr("height",H).attr("fill","#e8dfc8");

    // Terrain
    root.append("g").selectAll("path").data(contours).join("path")
      .attr("d",pathGen).attr("fill",d=>terrainColor(norm(d.value))).attr("stroke","none");
    root.append("g").selectAll("path").data(minorC).join("path")
      .attr("d",pathGen).attr("fill","none").attr("stroke","#7a6040").attr("stroke-width",0.35).attr("stroke-opacity",0.3);
    root.append("g").selectAll("path").data(majorC).join("path")
      .attr("d",pathGen).attr("fill","none").attr("stroke","#5e4828").attr("stroke-width",0.9).attr("stroke-opacity",0.55);

    root.append("rect").attr("width",W).attr("height",H).attr("fill","url(#tm-vig)").attr("pointer-events","none");

    // Arg flow lines
    root.append("g").selectAll("line").data(simLinks).join("line")
      .attr("x1",d=>nodeById[d.source]?.x||0).attr("y1",d=>nodeById[d.source]?.y||0)
      .attr("x2",d=>nodeById[d.target]?.x||0).attr("y2",d=>nodeById[d.target]?.y||0)
      .attr("stroke","rgba(50,28,8,0.13)").attr("stroke-width",0.9)
      .attr("stroke-dasharray","4,5").attr("marker-end","url(#tm-arr)");

    // Thesis labels
    worldview.theses.forEach(t => {
      const pts = nodes.filter(n => n.thesis === t.name);
      if (!pts.length) return;
      const cx = d3.mean(pts, n => n.x);
      const minY = d3.min(pts, n => n.y);
      root.append("text")
        .attr("x",cx).attr("y",minY-28).attr("text-anchor","middle")
        .attr("font-family","Georgia,serif").attr("font-size","10px")
        .attr("font-style","italic").attr("letter-spacing","2.5px")
        .attr("fill",color(t.name)).attr("opacity",0.75).attr("pointer-events","none")
        .text(t.name.toUpperCase());
    });

    // Node markers
    const sorted = [...nodes].sort((a,b)=>elevOf(a.id)-elevOf(b.id));
    const nodeG = root.append("g");
    const nodeEl = nodeG.selectAll("g").data(sorted).join("g")
      .attr("transform",d=>`translate(${d.x},${d.y})`).style("cursor","pointer");

    nodeEl.each(function(d) {
      const g = d3.select(this), elv = elevOf(d.id), col = color(d.thesis);
      if (elv >= 6) {
        const sz = 4.5+(elv-6)*0.5;
        g.append("polygon").attr("points",`0,${-sz} ${sz*0.75},${sz*0.55} ${-sz*0.75},${sz*0.55}`)
          .attr("fill","rgba(0,0,0,0.18)").attr("transform","translate(1.5,2)");
        g.append("polygon").attr("points",`0,${-sz} ${sz*0.75},${sz*0.55} ${-sz*0.75},${sz*0.55}`)
          .attr("fill",col).attr("stroke","rgba(30,15,5,0.6)").attr("stroke-width",0.7);
        const sw = sz*0.42;
        g.append("polygon").attr("points",`0,${-sz} ${sw},${-sz+sw*1.6} ${-sw},${-sz+sw*1.6}`)
          .attr("fill","#f8f4ee").attr("opacity",0.85);
      } else {
        const r = 3+elv*0.35;
        g.append("circle").attr("r",r+1).attr("fill","rgba(0,0,0,0.12)").attr("transform","translate(1,1.5)");
        g.append("circle").attr("r",r).attr("fill",col).attr("fill-opacity",0.88)
          .attr("stroke","rgba(30,15,5,0.5)").attr("stroke-width",0.6);
        g.append("line").attr("x1",-r).attr("x2",r).attr("y1",0).attr("y2",0).attr("stroke","rgba(30,15,5,0.3)").attr("stroke-width",0.5);
        g.append("line").attr("x1",0).attr("x2",0).attr("y1",-r).attr("y2",r).attr("stroke","rgba(30,15,5,0.3)").attr("stroke-width",0.5);
      }
    });

    const tip = App.tooltip;
    nodeEl
      .on("mouseover",(evt,d) => {
        const elv = elevOf(d.id).toFixed(1);
        tip.innerHTML = `<div class="tip-domain">${d.thesis === '_default' ? 'Unassigned' : d.thesis} · Elev. ${elv}</div>${d.text}`;
        tip.style.display="block";
      })
      .on("mousemove",evt => {
        tip.style.left=(evt.pageX+16)+"px"; tip.style.top=(evt.pageY+10)+"px";
      })
      .on("mouseout",()=>tip.style.display="none");

    // Border
    svg.append("rect").attr("x",8).attr("y",8).attr("width",W-16).attr("height",H-16)
      .attr("fill","none").attr("stroke","#7a6040").attr("stroke-width",1.5).attr("pointer-events","none");

    // Elevation legend
    const lg = svg.append("g").attr("transform",`translate(${W-82},${H-200})`).attr("pointer-events","none");
    lg.append("text").attr("x",8).attr("y",-12).attr("font-size","8px").attr("font-family","Georgia,serif")
      .attr("letter-spacing","1.5px").attr("fill","#5a3d20").text("ELEVATION");
    lg.append("rect").attr("width",14).attr("height",150).attr("fill","url(#tm-leg-grad)")
      .attr("stroke","#9a8060").attr("stroke-width",0.6);
    lg.append("text").attr("x",18).attr("y",6).attr("font-size","8px").attr("font-family","Georgia,serif").attr("fill","#5a3d20").text("High");
    lg.append("text").attr("x",18).attr("y",150).attr("font-size","8px").attr("font-family","Georgia,serif").attr("fill","#5a3d20").text("Low");

    // Title
    const tb = svg.append("g").attr("transform","translate(28,26)").attr("pointer-events","none");
    tb.append("text").attr("font-size","15px").attr("font-family","Georgia,serif").attr("font-weight","bold")
      .attr("letter-spacing","3px").attr("fill","#2e1c08")
      .text(worldview.name.toUpperCase());
    tb.append("text").attr("y",18).attr("font-size","9px").attr("font-family","Georgia,serif")
      .attr("font-style","italic").attr("letter-spacing","2px").attr("fill","#5a3d20")
      .text("Topographic Survey · Elevation = Argumentative Centrality");

    return { destroy() { svg.remove(); } };
  }

  return { render };
})();
