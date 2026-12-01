// Interactive knowledge graph of the site. Data comes from _plugins/site-graph.rb.
(function () {
  const root = document.getElementById("site-graph");
  if (!root || typeof d3 === "undefined") return;

  const TYPES = {
    post: "posts",
    eigenlucy: "eigenlucy",
    project: "projects",
    news: "news",
    page: "pages",
    tag: "tags",
    category: "categories",
  };
  const KIND_LABEL = { link: "links", tag: "tags", category: "categories", subtag: "related tags" };

  const svg = d3.select(root.querySelector(".sg-canvas"));
  const panel = root.querySelector(".sg-panel");
  const search = root.querySelector(".sg-search");
  const legend = root.querySelector(".sg-legend");
  const datalist = root.querySelector("#sg-titles");
  const hidden = new Set();
  let pinned = null;

  fetch(root.dataset.src)
    .then((r) => r.json())
    .then(init)
    .catch((err) => {
      panel.textContent = "Could not load graph data: " + err;
    });

  function init(data) {
    const nodes = data.nodes;
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const links = data.edges.filter((e) => byId.has(e.source) && byId.has(e.target)).map((e) => ({ ...e }));

    const neighbours = new Map(nodes.map((n) => [n.id, []]));
    links.forEach((l) => {
      neighbours.get(l.source).push({ id: l.target, kind: l.kind, dir: "out" });
      neighbours.get(l.target).push({ id: l.source, kind: l.kind, dir: "in" });
    });
    const radius = (n) => 4 + Math.sqrt(n.degree || 0) * 2.2;

    // Legend doubles as a type filter
    Object.entries(TYPES).forEach(([type, label]) => {
      const count = nodes.filter((n) => n.type === type).length;
      if (!count) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sg-chip";
      btn.setAttribute("aria-pressed", "true");
      btn.innerHTML = `<span class="sg-dot sg-${type}"></span>${label} <small>${count}</small>`;
      btn.addEventListener("click", () => {
        const on = hidden.has(type);
        on ? hidden.delete(type) : hidden.add(type);
        btn.setAttribute("aria-pressed", String(on));
        applyVisibility();
      });
      legend.appendChild(btn);
    });

    nodes
      .slice()
      .sort((a, b) => a.title.localeCompare(b.title))
      .forEach((n) => {
        const o = document.createElement("option");
        o.value = n.title;
        datalist.appendChild(o);
      });

    const width = () => svg.node().clientWidth || 800;
    const height = () => svg.node().clientHeight || 600;

    const viewport = svg.append("g");
    const linkSel = viewport
      .append("g")
      .attr("class", "sg-links")
      .selectAll("line")
      .data(links)
      .join("line")
      .attr("class", (d) => `sg-edge sg-edge-${d.kind}`);
    const nodeSel = viewport
      .append("g")
      .attr("class", "sg-nodes")
      .selectAll("g")
      .data(nodes, (d) => d.id)
      .join("g")
      .attr("class", (d) => `sg-node sg-${d.type}${d.degree >= 5 || (d.type !== "tag" && d.degree >= 3) ? " sg-labeled" : ""}`)
      .attr("tabindex", 0)
      .attr("role", "button")
      .attr("aria-label", (d) => `${d.title} (${d.type})`);
    nodeSel.append("circle").attr("r", radius);
    nodeSel
      .append("text")
      .attr("dy", (d) => -radius(d) - 3)
      .text((d) => (d.title.length > 34 ? d.title.slice(0, 32) + "…" : d.title));

    const sim = d3
      .forceSimulation(nodes)
      .force(
        "link",
        d3
          .forceLink(links)
          .id((d) => d.id)
          .distance((l) => (l.kind === "link" ? 70 : 45))
          .strength((l) => (l.kind === "link" ? 0.5 : 0.25))
      )
      .force("charge", d3.forceManyBody().strength(-140))
      .force(
        "collide",
        d3.forceCollide().radius((d) => radius(d) + 3)
      )
      .force(
        "x",
        d3.forceX(() => width() / 2).strength((d) => (d.degree ? 0.04 : 0.3))
      )
      .force(
        "y",
        d3.forceY(() => height() / 2).strength((d) => (d.degree ? 0.06 : 0.3))
      )
      .on("tick", () => {
        linkSel
          .attr("x1", (d) => d.source.x)
          .attr("y1", (d) => d.source.y)
          .attr("x2", (d) => d.target.x)
          .attr("y2", (d) => d.target.y);
        nodeSel.attr("transform", (d) => `translate(${d.x},${d.y})`);
      });

    const zoom = d3
      .zoom()
      .scaleExtent([0.2, 6])
      .on("zoom", (ev) => {
        viewport.attr("transform", ev.transform);
        root.classList.toggle("sg-zoomed", ev.transform.k > 1.6);
      });
    svg.call(zoom).on("dblclick.zoom", null);
    svg.on("click", (ev) => {
      if (ev.target === svg.node()) select(null);
    });

    nodeSel.call(
      d3
        .drag()
        .on("start", (ev, d) => {
          if (!ev.active) sim.alphaTarget(0.2).restart();
          d.fx = d.x;
          d.fy = d.y;
        })
        .on("drag", (ev, d) => {
          d.fx = ev.x;
          d.fy = ev.y;
        })
        .on("end", (ev, d) => {
          if (!ev.active) sim.alphaTarget(0);
          d.fx = null;
          d.fy = null;
        })
    );

    nodeSel
      .on("mouseenter", (_, d) => highlight(d))
      .on("mouseleave", () => highlight(pinned))
      .on("click", (ev, d) => {
        ev.stopPropagation();
        select(d);
      })
      .on("dblclick", (_, d) => (window.location.href = d.url))
      .on("keydown", (ev, d) => {
        if (ev.key === "Enter") ev.shiftKey ? (window.location.href = d.url) : select(d);
      });

    search.addEventListener("change", () => {
      const q = search.value.trim().toLowerCase();
      if (!q) return;
      const hit = nodes.find((n) => n.title.toLowerCase() === q) || nodes.find((n) => n.title.toLowerCase().includes(q));
      if (hit) select(hit, true);
    });

    function highlight(d) {
      if (!d) {
        root.classList.remove("sg-focus");
        nodeSel.classed("sg-on", false);
        linkSel.classed("sg-on", false);
        return;
      }
      const ids = new Set([d.id, ...neighbours.get(d.id).map((n) => n.id)]);
      root.classList.add("sg-focus");
      nodeSel.classed("sg-on", (n) => ids.has(n.id));
      linkSel.classed("sg-on", (l) => l.source.id === d.id || l.target.id === d.id);
    }

    function select(d, center) {
      pinned = d;
      nodeSel.classed("sg-pinned", (n) => d && n.id === d.id);
      highlight(d);
      renderPanel(d);
      if (d) {
        history.replaceState(null, "", "#" + encodeURIComponent(d.id));
        if (center)
          svg
            .transition()
            .duration(600)
            .call(
              zoom.transform,
              d3.zoomIdentity
                .translate(width() / 2, height() / 2)
                .scale(1.4)
                .translate(-d.x, -d.y)
            );
      } else {
        history.replaceState(null, "", window.location.pathname);
      }
    }

    function renderPanel(d) {
      panel.replaceChildren();
      if (!d) {
        panel.innerHTML = '<p class="sg-hint">Hover a node to see its neighbours. Click to pin it here. Drag to rearrange, scroll to zoom.</p>';
        return;
      }
      const h = document.createElement("h3");
      const a = document.createElement("a");
      a.href = d.url;
      a.textContent = d.title;
      h.appendChild(a);
      panel.appendChild(h);

      const meta = document.createElement("p");
      meta.className = "sg-meta";
      meta.innerHTML = `<span class="sg-dot sg-${d.type}"></span>${d.type}${d.date ? " · " + d.date : ""}`;
      panel.appendChild(meta);

      if (d.description && d.description !== d.title) {
        const p = document.createElement("p");
        p.textContent = d.description;
        panel.appendChild(p);
      }

      const groups = {};
      neighbours.get(d.id).forEach((n) => {
        const key = n.kind === "link" ? (n.dir === "out" ? "links to" : "linked from") : KIND_LABEL[n.kind];
        (groups[key] = groups[key] || []).push(byId.get(n.id));
      });
      Object.entries(groups).forEach(([label, items]) => {
        const h4 = document.createElement("h4");
        h4.textContent = `${label} (${items.length})`;
        panel.appendChild(h4);
        const ul = document.createElement("ul");
        items
          .sort((x, y) => x.title.localeCompare(y.title))
          .forEach((n) => {
            const li = document.createElement("li");
            const b = document.createElement("button");
            b.type = "button";
            b.className = "sg-link";
            b.innerHTML = `<span class="sg-dot sg-${n.type}"></span>`;
            b.append(n.title);
            b.addEventListener("click", () => select(n, true));
            li.appendChild(b);
            ul.appendChild(li);
          });
        panel.appendChild(ul);
      });
    }

    function applyVisibility() {
      const visible = (n) => !hidden.has(n.type);
      nodeSel.style("display", (n) => (visible(n) ? null : "none"));
      linkSel.style("display", (l) => (visible(l.source) && visible(l.target) ? null : "none"));
    }

    function fit() {
      const xs = nodes.map((n) => n.x),
        ys = nodes.map((n) => n.y);
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const pad = 40;
      const k = Math.min(2, (width() - pad * 2) / (x1 - x0 || 1), (height() - pad * 2) / (y1 - y0 || 1));
      svg.call(
        zoom.transform,
        d3.zoomIdentity
          .translate(width() / 2, height() / 2)
          .scale(k)
          .translate(-(x0 + x1) / 2, -(y0 + y1) / 2)
      );
    }

    // Lay out without animating, fit to view, then honour a deep link like /graph/#%2Fprojects%2Fwasp%2F
    sim.stop();
    sim.tick(300);
    sim.on("tick")();
    fit();
    const fromHash = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (id && byId.has(id) && (!pinned || pinned.id !== id)) select(byId.get(id), true);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
  }
})();
