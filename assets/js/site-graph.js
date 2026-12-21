// Interactive knowledge graph of the site. Data comes from _plugins/site-graph.rb.
//
// Shared core: data, side panel, search, type/edge filters, layout picker, deep
// links (?layout=…#/url/), options and fullscreen. Views render the graph:
// the 2D d3 view lives here; the 3D views live in site-graph-3d.js and register
// through window.SiteGraph.addLayout().
(function () {
  const root = document.getElementById("site-graph");
  if (!root) return;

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
  const DEFAULT_LAYOUT = "3d";
  const HINT_2D = "Hover a node to see its neighbours. Click to pin it here, double-click to open it. Drag nodes, scroll to zoom.";

  const stage = root.querySelector(".sg-stage");
  const panel = root.querySelector(".sg-panel");
  const search = root.querySelector(".sg-search");
  const legend = root.querySelector(".sg-legend");
  const datalist = root.querySelector("#sg-titles");
  const layoutSelect = root.querySelector(".sg-layout");
  const infoBtn = root.querySelector(".sg-info-btn");
  const info = root.querySelector(".sg-info");

  const core = {
    root,
    stage,
    TYPES,
    hidden: new Set(),
    hiddenKinds: new Set(),
    // Phones and small screens get a light 3D mode: no auto-rotate or particles by default,
    // and frames are only drawn while something moves (see site-graph-3d.js).
    lite: window.matchMedia("(pointer: coarse), (max-width: 768px)").matches,
    options: { rotate: true, particles: true, labels: true },
    pinned: null,
    layouts: {}, // id -> { label, info, view, order, hint, palette }
    views: new Set(),
    layout: null,
    ready: false,
    requested: new URLSearchParams(window.location.search).get("layout") || DEFAULT_LAYOUT,

    addLayout(id, spec) {
      core.layouts[id] = spec;
      core.views.add(spec.view);
      renderLayoutPicker();
      // The requested layout may arrive after a fallback was shown; switch to it unless the user picked one.
      if (core.ready && id === core.requested && !core.userChose && core.layout !== id) core.setLayout(id);
    },
    // Called when 3D can't run (no WebGL, or three.js failed to load).
    fallback() {
      core.requested = "force2d";
      if (core.ready && !core.layout) core.setLayout("force2d");
    },
    isVisible: (n) => !core.hidden.has(n.type),
    edgeVisible: (e) =>
      !core.hiddenKinds.has(e.kind) &&
      core.isVisible(core.byId.get(e.source.id || e.source)) &&
      core.isVisible(core.byId.get(e.target.id || e.target)),
    active: () => core.layouts[core.layout]?.view,

    highlight(d) {
      const v = core.active();
      if (v && v.started) v.highlight(d);
    },
    select(d, center) {
      core.pinned = d;
      core.views.forEach((v) => v.started && v.select(d, center && v === core.active()));
      renderPanel(d);
      updateUrl();
    },
    open(d) {
      window.location.href = d.url;
    },
    setLayout(id) {
      const spec = core.layouts[id];
      if (!spec) return;
      core.layout = id;
      core.views.forEach((v) => v !== spec.view && v.started && v.hide());
      root.dataset.palette = spec.palette || "default";
      spec.view.show();
      if (!spec.view.started) {
        spec.view.start(core);
        spec.view.started = true;
      }
      spec.view.setLayout?.(id);
      if (core.pinned) spec.view.select(core.pinned, true);
      layoutSelect.value = id;
      info.textContent = spec.info;
      if (!core.pinned) renderPanel(null);
      updateUrl();
    },
    refresh() {
      core.views.forEach((v) => v.started && v.applyVisibility());
    },
  };
  window.SiteGraph = core;

  function updateUrl() {
    const params = new URLSearchParams(window.location.search);
    if (core.layout && core.layout !== DEFAULT_LAYOUT) params.set("layout", core.layout);
    else params.delete("layout");
    const qs = params.toString();
    const hash = core.pinned ? "#" + encodeURIComponent(core.pinned.id) : "";
    history.replaceState(null, "", window.location.pathname + (qs ? "?" + qs : "") + hash);
  }

  function renderLayoutPicker() {
    const current = core.layout || layoutSelect.value;
    layoutSelect.replaceChildren(
      ...Object.entries(core.layouts)
        .sort((a, b) => a[1].order - b[1].order)
        .map(([id, spec]) => new Option(spec.label, id))
    );
    if (core.layouts[current]) layoutSelect.value = current;
  }

  // ── Controls ──
  layoutSelect.addEventListener("change", () => {
    core.userChose = true;
    core.setLayout(layoutSelect.value);
  });
  infoBtn.addEventListener("click", () => {
    info.hidden = !info.hidden;
    infoBtn.setAttribute("aria-expanded", String(!info.hidden));
  });
  root.querySelectorAll("[data-sg-edge]").forEach((cb) =>
    cb.addEventListener("change", () => {
      cb.checked ? core.hiddenKinds.delete(cb.dataset.sgEdge) : core.hiddenKinds.add(cb.dataset.sgEdge);
      core.refresh();
    })
  );
  if (core.lite) Object.assign(core.options, { rotate: false, particles: false });
  root.querySelectorAll("[data-sg-opt]").forEach((cb) => (cb.checked = !!core.options[cb.dataset.sgOpt]));
  root.querySelectorAll("[data-sg-opt]").forEach((cb) =>
    cb.addEventListener("change", () => {
      core.options[cb.dataset.sgOpt] = cb.checked;
      core.views.forEach((v) => v.started && v.setOptions?.(core.options));
    })
  );
  root.querySelector(".sg-fullscreen").addEventListener("click", () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else stage.requestFullscreen?.();
  });
  document.addEventListener("click", (ev) => {
    const opts = root.querySelector(".sg-options");
    if (opts.open && !opts.contains(ev.target)) opts.open = false;
  });

  fetch(root.dataset.src)
    .then((r) => r.json())
    .then(init)
    .catch((err) => {
      panel.textContent = "Could not load graph data: " + err;
    });

  function init(data) {
    const nodes = data.nodes;
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const edges = data.edges.filter((e) => byId.has(e.source) && byId.has(e.target));
    const neighbours = new Map(nodes.map((n) => [n.id, []]));
    edges.forEach((l) => {
      neighbours.get(l.source).push({ id: l.target, kind: l.kind, dir: "out" });
      neighbours.get(l.target).push({ id: l.source, kind: l.kind, dir: "in" });
    });
    Object.assign(core, { nodes, byId, edges, neighbours });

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
        const on = core.hidden.has(type);
        on ? core.hidden.delete(type) : core.hidden.add(type);
        btn.setAttribute("aria-pressed", String(on));
        core.refresh();
      });
      legend.appendChild(btn);
    });

    nodes
      .slice()
      .sort((a, b) => a.title.localeCompare(b.title))
      .forEach((n) => datalist.appendChild(new Option(n.title)));

    search.addEventListener("change", () => {
      const q = search.value.trim().toLowerCase();
      if (!q) return;
      const hit = nodes.find((n) => n.title.toLowerCase() === q) || nodes.find((n) => n.title.toLowerCase().includes(q));
      if (hit) core.select(hit, true);
    });

    const id = decodeURIComponent(window.location.hash.slice(1));
    if (id && byId.has(id)) core.pinned = byId.get(id);

    core.ready = true;
    if (core.layouts[core.requested]) core.setLayout(core.requested);
    // 3D layouts come from an ES module that may still be loading (three.js is fetched from a CDN).
    // Show 2D meanwhile if it is slow; the 3D view takes over as soon as it registers.
    else
      setTimeout(() => {
        if (!core.layout) core.setLayout("force2d");
      }, 8000);

    window.addEventListener("hashchange", () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (id && byId.has(id) && (!core.pinned || core.pinned.id !== id)) core.select(byId.get(id), true);
    });
  }

  function renderPanel(d) {
    panel.replaceChildren();
    if (!d) {
      const p = document.createElement("p");
      p.className = "sg-hint";
      p.textContent = core.layouts[core.layout]?.hint || HINT_2D;
      panel.appendChild(p);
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
    core.neighbours.get(d.id).forEach((n) => {
      const key = n.kind === "link" ? (n.dir === "out" ? "links to" : "linked from") : KIND_LABEL[n.kind];
      (groups[key] = groups[key] || []).push(core.byId.get(n.id));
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
          b.addEventListener("click", () => core.select(n, true));
          li.appendChild(b);
          ul.appendChild(li);
        });
      panel.appendChild(ul);
    });
  }

  // ── 2D view (d3): a force simulation plus several static layouts ──
  if (typeof d3 === "undefined") return;
  const svgEl = root.querySelector(".sg-canvas");
  const svg = d3.select(svgEl);
  const view2d = {
    show: () => svgEl.removeAttribute("hidden"),
    hide: () => svgEl.setAttribute("hidden", ""),
    start: start2d,
  };
  const LAYOUTS_2D = {
    force2d: { label: "2D force", order: 10, info: "Force-directed: linked pages pull together, everything else repels. Drag nodes to rearrange." },
    radial: {
      label: "Radial tree",
      order: 11,
      info: "Site hierarchy as a radial tree: each collection fans out from the centre, its pages, tags and categories on the rim.",
    },
    concentric: {
      label: "Concentric",
      order: 12,
      info: "Rings by connectedness: the most-linked nodes sit in the middle, loose ends on the outside.",
    },
    circle: { label: "Circle", order: 13, info: "Every node on one circle, grouped by type, so chords show links between groups." },
    grid: { label: "Grid", order: 14, info: "Nodes in a grid grouped by type and sorted by title. Good for scanning everything at once." },
  };
  Object.entries(LAYOUTS_2D).forEach(([id, spec]) => core.addLayout(id, { ...spec, view: view2d, hint: HINT_2D }));

  function start2d() {
    const nodes = core.nodes.map((n) => ({ ...n }));
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const links = core.edges.map((e) => ({ ...e }));
    const radius = (n) => 4 + Math.sqrt(n.degree || 0) * 2.2;
    const width = () => svgEl.clientWidth || 800;
    const height = () => svgEl.clientHeight || 600;
    const typeOrder = Object.keys(TYPES);
    const byTypeTitle = (a, b) => typeOrder.indexOf(a.type) - typeOrder.indexOf(b.type) || a.title.localeCompare(b.title);
    let current = null;

    const viewport = svg.append("g");
    const linkSel = viewport
      .append("g")
      .attr("class", "sg-links")
      .selectAll("path")
      .data(links)
      .join("path")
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

    // Layouts on a circle read better with edges bowed toward the centre.
    let center = [0, 0];
    const edgePath = (d) => {
      const s = d.source,
        t = d.target;
      if (current === "circle" || current === "radial") {
        const [cx, cy] = center;
        return `M${s.x},${s.y}Q${cx + (s.x + t.x - 2 * cx) * 0.15},${cy + (s.y + t.y - 2 * cy) * 0.15} ${t.x},${t.y}`;
      }
      return `M${s.x},${s.y}L${t.x},${t.y}`;
    };
    const draw = () => {
      linkSel.attr("d", edgePath);
      nodeSel.attr("transform", (d) => `translate(${d.x},${d.y})`);
    };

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
      .on("tick", draw)
      .stop();

    const zoom = d3
      .zoom()
      .scaleExtent([0.2, 6])
      .on("zoom", (ev) => {
        viewport.attr("transform", ev.transform);
        root.classList.toggle("sg-zoomed", ev.transform.k > 1.6);
      });
    svg.call(zoom).on("dblclick.zoom", null);
    svg.on("click", (ev) => {
      if (ev.target === svgEl) core.select(null);
    });

    nodeSel.call(
      d3
        .drag()
        .on("start", (ev, d) => {
          if (current === "force2d" && !ev.active) sim.alphaTarget(0.2).restart();
          d.fx = d.x;
          d.fy = d.y;
        })
        .on("drag", (ev, d) => {
          d.fx = d.x = ev.x;
          d.fy = d.y = ev.y;
          if (current !== "force2d") draw();
        })
        .on("end", (ev, d) => {
          if (current === "force2d" && !ev.active) sim.alphaTarget(0);
          d.fx = null;
          d.fy = null;
        })
    );

    const orig = (d) => core.byId.get(d.id);
    nodeSel
      .on("mouseenter", (_, d) => highlight(d))
      .on("mouseleave", () => highlight(core.pinned))
      .on("click", (ev, d) => {
        ev.stopPropagation();
        core.select(orig(d));
      })
      .on("dblclick", (_, d) => core.open(d))
      .on("keydown", (ev, d) => {
        if (ev.key === "Enter") ev.shiftKey ? core.open(d) : core.select(orig(d));
      });

    function highlight(d) {
      if (!d) {
        root.classList.remove("sg-focus");
        nodeSel.classed("sg-on", false);
        linkSel.classed("sg-on", false);
        return;
      }
      const ids = new Set([d.id, ...core.neighbours.get(d.id).map((n) => n.id)]);
      root.classList.add("sg-focus");
      nodeSel.classed("sg-on", (n) => ids.has(n.id));
      linkSel.classed("sg-on", (l) => l.source.id === d.id || l.target.id === d.id);
    }

    function fit(animate) {
      const shown = nodes.filter((n) => core.isVisible(n));
      if (!shown.length) return;
      const xs = shown.map((n) => n.x),
        ys = shown.map((n) => n.y);
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const pad = 40;
      const k = Math.min(2, (width() - pad * 2) / (x1 - x0 || 1), (height() - pad * 2) / (y1 - y0 || 1));
      const t = d3.zoomIdentity
        .translate(width() / 2, height() / 2)
        .scale(k)
        .translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
      (animate ? svg.transition().duration(500) : svg).call(zoom.transform, t);
    }

    // Static layouts: target positions around the centre of the canvas.
    function staticPositions(id) {
      const w = width(),
        h = height(),
        cx = w / 2,
        cy = h / 2;
      center = [cx, cy];
      const R = Math.min(w, h) * 0.45;
      const pos = new Map();
      const sorted = nodes.slice().sort(byTypeTitle);
      if (id === "circle") {
        sorted.forEach((n, i) => {
          const a = (i / sorted.length) * Math.PI * 2 - Math.PI / 2;
          pos.set(n.id, [cx + Math.cos(a) * R, cy + Math.sin(a) * R]);
        });
      } else if (id === "grid") {
        const cols = Math.ceil(Math.sqrt(sorted.length * (w / h)));
        const step = Math.min((w - 80) / cols, 70);
        const rows = Math.ceil(sorted.length / cols);
        sorted.forEach((n, i) => pos.set(n.id, [cx + ((i % cols) - (cols - 1) / 2) * step, cy + (Math.floor(i / cols) - (rows - 1) / 2) * step]));
      } else if (id === "concentric") {
        const levels = d3.groups(
          nodes.slice().sort((a, b) => b.degree - a.degree || byTypeTitle(a, b)),
          (n) => Math.min(5, Math.floor(Math.log2(1 + n.degree)))
        );
        levels.sort((a, b) => b[0] - a[0]);
        levels.forEach(([, ring], li) => {
          const r = (R * (li + 0.6)) / (levels.length - 0.4);
          ring.forEach((n, i) => {
            const a = (i / ring.length) * Math.PI * 2 + li * 0.4;
            pos.set(n.id, [cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
          });
        });
      } else if (id === "radial") {
        const tree = d3.hierarchy({
          id: "root",
          children: typeOrder
            .map((t) => ({
              id: "type:" + t,
              children: nodes
                .filter((n) => n.type === t)
                .sort(byTypeTitle)
                .map((n) => ({ id: n.id })),
            }))
            .filter((g) => g.children.length),
        });
        d3.cluster().size([Math.PI * 2, R])(tree);
        tree.leaves().forEach((l) => pos.set(l.data.id, [cx + Math.cos(l.x - Math.PI / 2) * l.y, cy + Math.sin(l.x - Math.PI / 2) * l.y]));
      }
      return pos;
    }

    view2d.setLayout = (id) => {
      const first = current === null;
      current = id;
      root.classList.toggle("sg-static", id !== "force2d");
      if (id === "force2d") {
        sim.alpha(1);
        for (let i = 0; i < 300; i++) sim.tick();
        draw();
        fit(!first);
        return;
      }
      sim.stop();
      const pos = staticPositions(id);
      nodes.forEach((n) => ([n.x, n.y] = pos.get(n.id) || [n.x, n.y]));
      if (first) {
        draw();
        fit(false);
        return;
      }
      nodeSel
        .transition()
        .duration(600)
        .attr("transform", (d) => `translate(${d.x},${d.y})`);
      linkSel.transition().duration(600).attr("d", edgePath);
      fit(true);
    };
    view2d.highlight = highlight;
    view2d.select = (d, centerOn) => {
      nodeSel.classed("sg-pinned", (n) => d && n.id === d.id);
      highlight(d);
      const n = d && byId.get(d.id);
      if (n && centerOn)
        svg
          .transition()
          .duration(600)
          .call(
            zoom.transform,
            d3.zoomIdentity
              .translate(width() / 2, height() / 2)
              .scale(1.4)
              .translate(-n.x, -n.y)
          );
    };
    view2d.applyVisibility = () => {
      nodeSel.style("display", (n) => (core.isVisible(n) ? null : "none"));
      linkSel.style("display", (l) => (core.edgeVisible(l) ? null : "none"));
    };
    view2d.setOptions = (o) => root.classList.toggle("sg-labels-on", o.labels);

    view2d.applyVisibility();
    view2d.setOptions(core.options);
  }
})();
