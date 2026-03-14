/* Chord diagram — cross-domain argument flow between theses */
const ChordDiagram = (() => {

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

  function color(thesis) { return THESIS_COLORS[thesis] || THESIS_COLORS["_default"]; }

  function render(container, worldview) {
    const W = container.clientWidth, H = container.clientHeight;

    if (!worldview.theses || worldview.theses.length < 2) {
      const msg = d3.select(container).append("div").attr("class","no-data-msg");
      msg.append("p").text("Chord diagram requires a worldview with thesis domains defined.");
      msg.append("p").attr("class","sub").text("Try the Transcendental Argument worldview.");
      return { destroy() { msg.remove(); } };
    }

    const propThesis = {};
    worldview.theses.forEach(t => t.propositionIds.forEach(p => propThesis[p] = t.name));

    const thesisNames = worldview.theses.map(t => t.name);
    const n = thesisNames.length;
    const idx = {};
    thesisNames.forEach((name, i) => idx[name] = i);

    // Build matrix: matrix[i][j] = # arguments flowing from thesis i to thesis j
    const matrix = Array.from({length: n}, () => Array(n).fill(0));
    worldview.arguments.forEach(arg => {
      const toThesis = propThesis[arg.conclusion];
      if (!toThesis) return;
      const j = idx[toThesis];
      if (j === undefined) return;
      arg.premises.forEach(p => {
        const fromThesis = propThesis[p];
        if (!fromThesis) return;
        const i = idx[fromThesis];
        if (i === undefined) return;
        matrix[i][j]++;
      });
    });

    // Ensure no thesis has all zeros (add tiny self-loop for layout stability)
    thesisNames.forEach((_,i) => {
      if (matrix[i].every(v=>v===0) && matrix.every(row=>row[i]===0)) matrix[i][i] = 0.1;
    });

    const outerR = Math.min(W, H) * 0.42;
    const innerR = outerR * 0.78;
    const cx = W/2, cy = H/2;

    const svg = d3.select(container).append("svg").attr("width",W).attr("height",H);

    // Bg
    svg.append("rect").attr("width",W).attr("height",H).attr("fill","#080812");

    const defs = svg.append("defs");
    // Glow
    const glow = defs.append("filter").attr("id","cd-glow");
    glow.append("feGaussianBlur").attr("in","SourceGraphic").attr("stdDeviation","4").attr("result","blur");
    const gm = glow.append("feMerge");
    gm.append("feMergeNode").attr("in","blur");
    gm.append("feMergeNode").attr("in","SourceGraphic");

    const root = svg.append("g").attr("transform",`translate(${cx},${cy})`);
    svg.call(d3.zoom().scaleExtent([0.5,3]).on("zoom", e => root.attr("transform",
      `translate(${cx + e.transform.x},${cy + e.transform.y}) scale(${e.transform.k})`)));

    // Chord layout
    const chord = d3.chord().padAngle(0.05).sortSubgroups(d3.descending);
    const chords = chord(matrix);

    const arc = d3.arc().innerRadius(innerR).outerRadius(outerR);
    const ribbon = d3.ribbon().radius(innerR - 2);

    // Draw chords
    const chordG = root.append("g").attr("class","chords");
    const tip = App.tooltip;

    chordG.selectAll("path").data(chords).join("path")
      .attr("d", ribbon)
      .attr("fill", d => color(thesisNames[d.source.index]))
      .attr("fill-opacity", 0.18)
      .attr("stroke", d => color(thesisNames[d.source.index]))
      .attr("stroke-width", 0.5)
      .attr("stroke-opacity", 0.35)
      .style("cursor","pointer")
      .on("mouseover", function(evt, d) {
        const from = thesisNames[d.source.index];
        const to   = thesisNames[d.target.index];
        const count = Math.round(d.source.value);
        d3.select(this).attr("fill-opacity",0.55).attr("stroke-opacity",0.8);
        tip.innerHTML = `<div class="tip-domain">${from} → ${to}</div>${count} argument flow${count !== 1 ? 's' : ''} from ${from} to ${to}`;
        tip.style.display="block";
      })
      .on("mousemove", evt => {
        tip.style.left=(evt.pageX+16)+"px"; tip.style.top=(evt.pageY+10)+"px";
      })
      .on("mouseout", function() {
        d3.select(this).attr("fill-opacity",0.18).attr("stroke-opacity",0.35);
        tip.style.display="none";
      });

    // Draw arcs (thesis segments)
    const arcG = root.append("g").attr("class","arcs");
    const group = arcG.selectAll("g").data(chords.groups).join("g");

    group.append("path")
      .attr("d", arc)
      .attr("fill", d => color(thesisNames[d.index]))
      .attr("fill-opacity", 0.85)
      .attr("stroke", d => color(thesisNames[d.index]))
      .attr("stroke-width", 0.5)
      .attr("filter","url(#cd-glow)")
      .style("cursor","pointer")
      .on("mouseover", function(evt, d) {
        const name = thesisNames[d.index];
        const outflow = matrix[d.index].reduce((a,b)=>a+b,0);
        const inflow  = matrix.reduce((a,row)=>a+row[d.index],0);
        d3.select(this).attr("fill-opacity",1);
        // Highlight connected chords
        chordG.selectAll("path")
          .attr("fill-opacity", c => c.source.index===d.index||c.target.index===d.index ? 0.6 : 0.05)
          .attr("stroke-opacity", c => c.source.index===d.index||c.target.index===d.index ? 0.8 : 0.1);
        tip.innerHTML = `<div class="tip-domain">${name}</div>Out-flow: ${Math.round(outflow)} · In-flow: ${Math.round(inflow)} arguments`;
        tip.style.display="block";
      })
      .on("mousemove", evt => {
        tip.style.left=(evt.pageX+16)+"px"; tip.style.top=(evt.pageY+10)+"px";
      })
      .on("mouseout", function() {
        d3.select(this).attr("fill-opacity",0.85);
        chordG.selectAll("path").attr("fill-opacity",0.18).attr("stroke-opacity",0.35);
        tip.style.display="none";
      });

    // Tick marks on arcs
    group.append("g").each(function(d) {
      const g = d3.select(this);
      const step = (d.endAngle - d.startAngle) / 3;
      d3.range(d.startAngle, d.endAngle, step).forEach(angle => {
        g.append("line")
          .attr("x1", Math.sin(angle) * innerR)
          .attr("y1", -Math.cos(angle) * innerR)
          .attr("x2", Math.sin(angle) * (innerR - 6))
          .attr("y2", -Math.cos(angle) * (innerR - 6))
          .attr("stroke","rgba(255,255,255,0.2)").attr("stroke-width",0.5);
      });
    });

    // Labels
    group.append("text")
      .each(d => { d.angle = (d.startAngle + d.endAngle) / 2; })
      .attr("dy","0.35em")
      .attr("transform", d => {
        const r = outerR + 14;
        return `rotate(${(d.angle * 180/Math.PI - 90)}) translate(${r},0)${d.angle > Math.PI ? " rotate(180)" : ""}`;
      })
      .attr("text-anchor", d => d.angle > Math.PI ? "end" : "start")
      .attr("font-family","system-ui,sans-serif")
      .attr("font-size","11px").attr("font-weight","600")
      .attr("letter-spacing","1.5px")
      .attr("fill", d => color(thesisNames[d.index]))
      .attr("opacity",0.85)
      .text(d => thesisNames[d.index].toUpperCase());

    // Center label
    root.append("text").attr("text-anchor","middle").attr("dy","0.35em")
      .attr("font-family","system-ui,sans-serif").attr("font-size","11px")
      .attr("fill","rgba(255,255,255,0.3)").attr("letter-spacing","2px")
      .text("ARGUMENT FLOW");

    // Title
    svg.append("text").attr("x",W/2).attr("y",32).attr("text-anchor","middle")
      .attr("font-family","system-ui,sans-serif").attr("font-size","13px")
      .attr("letter-spacing","3px").attr("fill","rgba(255,255,255,0.45)")
      .text(worldview.name.toUpperCase());
    svg.append("text").attr("x",W/2).attr("y",50).attr("text-anchor","middle")
      .attr("font-family","system-ui,sans-serif").attr("font-size","9px")
      .attr("letter-spacing","2px").attr("fill","rgba(255,255,255,0.2)")
      .text("Cross-domain argument flow · Chord width = connection strength");

    return { destroy() { svg.remove(); } };
  }

  return { render };
})();
