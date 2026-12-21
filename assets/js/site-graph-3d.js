// 3D layouts for the site knowledge graph. Registers with the shared core in
// site-graph.js (window.SiteGraph):
//
//   garden  – in the visual language of Sophia Labs' Garden: a dim forest scene,
//             toon-shaded nodes (rings for collections, cards for pages, crystals
//             for tags), vine-like hierarchy edges arcing above and "mycelium"
//             wires dipping below with particles flowing along them.
//   force3d – a 3D force-directed layout of spheres and straight edges.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const HINT_3D = "Hover a node or edge to see what it is. Click to pin it here, double-click to open it. Drag to orbit, scroll to zoom.";

const GARDEN = {
  background: 0x2a3328,
  stone: 0x6b7568,
  cream: 0xf8faf5,
  outline: 0x2a2f29,
  nodes: {
    folder: 0x9cbd6a,
    post: 0xe8eddf,
    eigenlucy: 0xb88a9a,
    project: 0xd4e4be,
    news: 0xc49a7c,
    page: 0x8ba5b8,
    tag: 0xb8d192,
    category: 0xb8937a,
  },
};

// Same palette as the 2D view's legend.
const BRIGHT = {
  post: 0xe4572e,
  eigenlucy: 0xb5179e,
  project: 0x2a9d8f,
  news: 0xe9c46a,
  page: 0x6c8ebf,
  tag: 0x8d99ae,
  category: 0x7b2cbf,
};

// Wire styling by edge kind: colour and particle behaviour.
const WIRES = {
  link: { color: 0x9a8bb0, shape: "sphere", count: 3, speed: 0.8, motion: "continuous", swell: true, trail: false, arrow: true, label: "links to" },
  tag: { color: 0x7d9b8a, shape: "disc", count: 2, speed: 0.7, motion: "continuous", swell: false, trail: false, arrow: false, label: "tagged" },
  category: {
    color: 0x8ba5b8,
    shape: "sphere",
    count: 2,
    speed: 0.5,
    motion: "stepping",
    swell: false,
    trail: false,
    arrow: false,
    label: "in category",
  },
  subtag: {
    color: 0xa3b87a,
    shape: "sphere",
    count: 2,
    speed: 1.3,
    motion: "continuous",
    swell: true,
    trail: true,
    arrow: false,
    label: "parent tag of",
  },
};
const PARTICLE_SPEED = 0.055;
const PARTICLE_SIZE = 0.035;
const PARTICLE_OPACITY = 0.8;

const FOLDER_ORDER = ["post", "eigenlucy", "project", "news", "page", "tag", "category"];
const DOC_TYPES = new Set(["post", "eigenlucy", "project", "news", "page"]);

/** Stable pseudo-random number in [0, 1) from a string (FNV-1a). */
function hashRandom(seed, salt = 0) {
  let h = 0x811c9dc5 ^ salt;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return ((h >>> 0) % 10000) / 10000;
}

function webglAvailable() {
  try {
    const c = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch (_) {
    return false;
  }
}

/** A core view backed by its own canvas inside the shared stage. */
function makeView(build) {
  const view = {};
  let container = null;
  view.show = () => {
    container?.removeAttribute("hidden");
    view.resume?.();
  };
  view.hide = () => {
    container?.setAttribute("hidden", "");
    view.pause?.();
  };
  view.start = () => {
    container = document.createElement("div");
    container.className = "sg-3d";
    core.stage.appendChild(container);
    build(view, new Stage(view, container));
  };
  return view;
}

/**
 * Shared scaffolding: renderer, camera, orbit controls, render loop, picking,
 * tooltip, projected labels and smooth camera focus. Layouts add their own
 * meshes and hook into onFrame/applyStyles.
 */
class Stage {
  constructor(view, container) {
    this.view = view;
    this.container = container;
    this.reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Light mode (phones, small screens): lower resolution, no idle motion, render on demand.
    this.lite = !!core.lite;
    this.still = this.reduceMotion || this.lite; // no floating nodes or breathing wires
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, this.width() / this.height(), 0.1, 2000);
    this.renderer = new THREE.WebGLRenderer({ antialias: !this.lite, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.lite ? 1.25 : 2));
    this.renderer.setSize(this.width(), this.height(), false);
    this.renderer.domElement.className = "sg-3d-canvas";
    container.appendChild(this.renderer.domElement);

    this.nodeGroup = new THREE.Group();
    this.edgeGroup = new THREE.Group();
    this.scene.add(this.edgeGroup, this.nodeGroup);

    this.labelLayer = document.createElement("div");
    this.labelLayer.className = "sg-3d-labels";
    this.tooltip = document.createElement("div");
    this.tooltip.className = "sg-3d-tooltip";
    this.tooltip.hidden = true;
    container.append(this.labelLayer, this.tooltip);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.autoRotateSpeed = 0.08;
    this.controls.addEventListener("change", () => this.schedule());
    this.continuous = () => false; // layouts with idle animation override this

    this.meshes = new Map(); // id -> mesh (nodes only)
    this.titles = new Map(); // id -> label text
    this.labelEls = new Map();
    this.hoverId = null;
    this.hoverEdge = null;
    this.pinnedId = null;
    this.focusIds = null;
    this.focusTarget = null;
    this.focusDistance = null;
    this.onFrame = () => {};
    this.applyStyles = () => {};
    this.baseLabels = () => [];
    this.edgeMeshes = () => [];
    this.edgeText = () => "";

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.clock = new THREE.Clock();
    this.frame = null;
    this.onScreen = true;
    this.bindEvents();

    new IntersectionObserver(([entry]) => {
      this.onScreen = entry.isIntersecting;
      this.onScreen ? this.schedule() : this.stop();
    }).observe(container);
    new ResizeObserver(() => this.resize()).observe(container);
    view.pause = () => this.stop();
    view.resume = () => {
      this.resize();
      this.schedule();
    };
  }

  width() {
    return this.container.clientWidth || 800;
  }
  height() {
    return this.container.clientHeight || 600;
  }

  /** Point the camera at a scene of the given centre and radius. */
  frameScene(center, radius, elevation = 0.55) {
    // 45° is the vertical FOV; on portrait screens the horizontal FOV is narrower, so back off to fit.
    const aspect = this.width() / this.height();
    this.home = { center: center.clone(), distance: radius / Math.sin(THREE.MathUtils.degToRad(22.5)) / Math.min(1, aspect) };
    const d = this.home.distance;
    this.controls.target.copy(center);
    this.camera.position.copy(center).add(new THREE.Vector3(0, Math.sin(elevation) * d, Math.cos(elevation) * d));
    this.controls.minDistance = radius * 0.15;
    this.controls.maxDistance = d * 2.5;
    this.camera.far = d * 10;
    this.camera.updateProjectionMatrix();
  }

  addNode(id, mesh, title) {
    mesh.userData.id = id;
    this.nodeGroup.add(mesh);
    this.meshes.set(id, mesh);
    this.titles.set(id, title);
  }

  bindEvents() {
    const canvas = this.renderer.domElement;
    canvas.addEventListener("pointermove", (ev) => {
      if (ev.buttons) return;
      const hit = this.pick(ev);
      const nextHover = hit.id ?? null;
      const nextEdge = hit.edge ?? null;
      if (nextHover !== this.hoverId || nextEdge !== this.hoverEdge) {
        this.hoverId = nextHover;
        this.hoverEdge = nextEdge;
        this.restyle();
      }
      canvas.style.cursor = this.hoverId || this.hoverEdge ? "pointer" : "grab";
      if (this.hoverId || this.hoverEdge) {
        const rect = canvas.getBoundingClientRect();
        this.tooltip.textContent = this.hoverId ? this.nodeText(this.hoverId) : this.edgeText(this.hoverEdge);
        this.tooltip.style.transform = `translate(${ev.clientX - rect.left + 12}px, ${ev.clientY - rect.top + 12}px)`;
        this.tooltip.hidden = false;
      } else this.tooltip.hidden = true;
    });
    canvas.addEventListener("pointerleave", () => {
      this.hoverId = this.hoverEdge = null;
      this.tooltip.hidden = true;
      this.restyle();
    });
    let down = null;
    canvas.addEventListener("pointerdown", (ev) => {
      down = { x: ev.clientX, y: ev.clientY };
      this.controls.autoRotate = false;
    });
    canvas.addEventListener("pointerup", (ev) => {
      if (!down || Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > 5) return;
      const hit = this.pick(ev);
      if (hit.id && core.byId.has(hit.id)) core.select(core.byId.get(hit.id), true);
      else if (hit.id) this.focusOn(this.meshes.get(hit.id).position, this.home.distance * 0.55);
      else if (hit.edge) core.select(core.byId.get(hit.edge.source), true);
      else core.select(null);
    });
    canvas.addEventListener("dblclick", (ev) => {
      const hit = this.pick(ev);
      if (hit.id && core.byId.has(hit.id)) core.open(core.byId.get(hit.id));
    });
  }

  nodeText(id) {
    const n = core.byId.get(id);
    return n ? `${n.title} · ${n.type}` : this.titles.get(id);
  }

  pick(ev) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const nodeHit = this.raycaster.intersectObjects(
      this.nodeGroup.children.filter((m) => m.visible),
      false
    )[0];
    if (nodeHit) return { id: nodeHit.object.userData.id };
    const edgeHit = this.raycaster.intersectObjects(
      this.edgeMeshes().filter((m) => m.visible),
      false
    )[0];
    if (edgeHit) return { edge: edgeHit.object.userData.edge };
    return {};
  }

  nodeVisible(id) {
    const n = core.byId.get(id);
    if (n) return core.isVisible(n);
    return !id.startsWith("folder:") || !core.hidden.has(id.slice(7));
  }

  restyle() {
    this.applyStyles();
    this.renderLabels();
    this.schedule();
  }

  select(d, center) {
    this.pinnedId = d ? d.id : null;
    this.focusIds = d ? new Set([d.id, ...core.neighbours.get(d.id).map((n) => n.id), ...(this.extraFocus?.(d) || [])]) : null;
    this.restyle();
    if (d && center)
      this.focusOn(this.meshes.get(d.id).position, Math.min(this.camera.position.distanceTo(this.controls.target), this.home.distance * 0.6));
    if (!d && center !== false && this.home) this.focusOn(this.home.center, null);
  }

  focusOn(point, distance) {
    this.focusTarget = point.clone();
    this.focusDistance = distance;
    this.schedule();
  }

  renderLabels() {
    const wanted = new Set(this.baseLabels());
    if (this.pinnedId) {
      wanted.add(this.pinnedId);
      core.neighbours.get(this.pinnedId)?.forEach((n) => wanted.add(n.id));
    }
    this.labelEls.forEach((el, id) => {
      if (!wanted.has(id)) {
        el.remove();
        this.labelEls.delete(id);
      }
    });
    wanted.forEach((id) => {
      if (this.labelEls.has(id) || !this.meshes.has(id)) return;
      const el = document.createElement("div");
      el.className = "sg-3d-label" + (id === this.pinnedId ? " sg-3d-label-main" : "") + (id.startsWith("folder:") ? " sg-3d-label-folder" : "");
      const t = this.titles.get(id);
      el.textContent = t.length > 40 ? t.slice(0, 38) + "…" : t;
      this.labelLayer.appendChild(el);
      this.labelEls.set(id, el);
    });
  }

  placeLabels() {
    const w = this.width(),
      h = this.height();
    const v = (this._v ||= new THREE.Vector3());
    this.labelEls.forEach((el, id) => {
      const mesh = this.meshes.get(id);
      v.copy(mesh.position).project(this.camera);
      const visible = mesh.visible && v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
      el.style.display = visible ? "" : "none";
      if (visible) el.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px) translate(-50%, -150%)`;
    });
  }

  tick() {
    this.frame = null;
    const elapsed = this.reduceMotion ? 0 : this.clock.getElapsedTime();
    this.onFrame(elapsed);
    if (this.focusTarget) {
      this.controls.target.lerp(this.focusTarget, 0.08);
      if (this.focusDistance) {
        const dir = (this._d ||= new THREE.Vector3()).copy(this.camera.position).sub(this.controls.target);
        const dist = dir.length();
        dir.setLength(dist + (this.focusDistance - dist) * 0.08);
        this.camera.position.copy(this.controls.target).add(dir);
      }
      if (this.controls.target.distanceTo(this.focusTarget) < 0.01) this.focusTarget = null;
    }
    const moved = this.controls.update(); // true while damping is still settling
    this.renderer.render(this.scene, this.camera);
    this.placeLabels();
    // Keep drawing only while something is moving; interaction, focus and restyles reschedule.
    if (moved || this.controls.autoRotate || this.focusTarget || this.continuous()) this.schedule();
  }
  schedule() {
    if (!this.frame && this.onScreen && !this.container.hidden) this.frame = requestAnimationFrame(() => this.tick());
  }
  stop() {
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = null;
  }
  resize() {
    const w = this.width(),
      h = this.height();
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.schedule();
  }

  /** Wire the stage into the core view interface and start rendering. */
  begin() {
    const view = this.view;
    view.highlight = (d) => {
      this.hoverId = d ? d.id : null;
      this.restyle();
    };
    view.select = (d, center) => this.select(d, center);
    view.applyVisibility = () => this.restyle();
    view.setOptions = (o) => {
      this.controls.autoRotate = o.rotate && !this.reduceMotion;
      this.options = o;
      this.restyle();
    };
    view.setOptions(core.options);
    this.schedule();
  }
}

// ── Garden ──────────────────────────────────────────────────────────────────

function buildGarden(view, stage) {
  const { scene } = stage;
  scene.background = new THREE.Color(GARDEN.background);
  scene.add(new THREE.AmbientLight(0xffffff, 1.8));
  const key = new THREE.DirectionalLight(0xffffff, 1.15);
  key.position.set(5, 10, 5);
  const rim = new THREE.DirectionalLight(0xffffff, 0.85);
  rim.position.set(-5, 3, -8);
  scene.add(key, rim);
  const vineGroup = new THREE.Group();
  const particleGroup = new THREE.Group();
  scene.add(vineGroup, particleGroup);

  // Layout: collections on an inner ring, their members fanned outward and below.
  const folders = FOLDER_ORDER.map((type) => ({
    id: `folder:${type}`,
    title: core.TYPES[type],
    children: core.nodes.filter((n) => n.type === type).sort((a, b) => a.title.localeCompare(b.title)),
  })).filter((f) => f.children.length);

  const total = core.nodes.length + folders.length;
  const spread = Math.max(1, Math.sqrt(total / 8)) * 0.4;
  const weights = folders.map((f) => Math.pow(f.children.length, 0.6));
  const weightSum = weights.reduce((a, b) => a + b, 0);
  const positions = new Map();
  let acc = 0;
  folders.forEach((f, i) => {
    const a0 = (acc / weightSum) * Math.PI * 2;
    acc += weights[i];
    const a1 = (acc / weightSum) * Math.PI * 2;
    const angle = (a0 + a1) / 2;
    const r = 1.3 * spread + (hashRandom(f.id, 1) - 0.5) * 0.4;
    const fp = new THREE.Vector3(Math.cos(angle) * r, (hashRandom(f.id, 2) - 0.5) * 0.5, Math.sin(angle) * r);
    positions.set(f.id, fp);

    const pad = (a1 - a0) * 0.1;
    const rows = Math.ceil(f.children.length / 12);
    const perRow = Math.ceil(f.children.length / rows);
    f.children.forEach((n, j) => {
      const row = j % rows;
      const k = Math.floor(j / rows);
      const t = perRow > 1 ? (k + 0.5 * (row % 2)) / perRow : 0.5;
      const ca = a0 + pad + t * (a1 - a0 - pad * 2) + (hashRandom(n.id, 0) - 0.5) * 0.05;
      const cr = (1.3 + 1.65) * spread + row * 0.95 + (hashRandom(n.id, 1) - 0.5) * 0.4;
      positions.set(
        n.id,
        new THREE.Vector3(fp.x + Math.cos(ca) * cr, -2.0 - row * 0.35 + (hashRandom(n.id, 2) - 0.5) * 0.5, fp.z + Math.sin(ca) * cr)
      );
    });
  });

  const box = new THREE.Box3().setFromPoints([...positions.values()]);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  stage.frameScene(sphere.center, sphere.radius * 0.9, 0.62);
  scene.fog = new THREE.Fog(GARDEN.background, stage.home.distance * 0.8, stage.home.distance * 2.4);
  addDust(scene, sphere.radius, sphere.center);

  // Nodes
  const colors = new Map();
  const floats = new Map();
  const toon = (color) => new THREE.MeshToonMaterial({ color, transparent: true, opacity: 1 });
  const place = (id, mesh, color, title) => {
    const p = positions.get(id);
    mesh.position.copy(p);
    mesh.userData.baseY = p.y;
    stage.addNode(id, mesh, title);
    colors.set(id, color);
    floats.set(id, { phase: hashRandom(id, 60) * Math.PI * 2, amp: 0.03 + hashRandom(id, 61) * 0.02, speed: 0.4 + hashRandom(id, 62) * 0.2 });
  };

  folders.forEach((f) => {
    const size = 0.35 * 1.3;
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(size * 0.62, size * 0.24, 10, 20), toon(GARDEN.nodes.folder));
    mesh.rotation.set(-Math.PI * 0.35, 0, hashRandom(f.id, 50) * 0.3 - 0.15);
    place(f.id, mesh, GARDEN.nodes.folder, f.title);
  });
  core.nodes.forEach((n) => {
    const color = GARDEN.nodes[n.type] ?? GARDEN.nodes.page;
    const grow = 1 + Math.min(n.degree || 0, 12) * 0.035;
    let mesh;
    if (DOC_TYPES.has(n.type)) {
      const size = 0.35 * 0.75 * grow;
      const geo = new THREE.BoxGeometry(size * 1.1, size * 0.2, size * 1.4);
      mesh = new THREE.Mesh(geo, toon(color));
      mesh.rotation.set(0, hashRandom(n.id, 50) * Math.PI * 0.4 - 0.2, (hashRandom(n.id, 51) - 0.5) * 0.12);
      mesh.add(
        new THREE.LineSegments(
          new THREE.EdgesGeometry(geo, 20),
          new THREE.LineBasicMaterial({ color: GARDEN.outline, transparent: true, opacity: 0.62, depthWrite: false })
        )
      );
    } else {
      const size = 0.35 * 0.8 * grow;
      mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(size * 0.8, 0), toon(color));
      mesh.rotation.set(hashRandom(n.id, 52) * Math.PI * 2, hashRandom(n.id, 53) * Math.PI * 2, hashRandom(n.id, 54) * Math.PI * 2);
    }
    place(n.id, mesh, color, n.title);
  });

  // Hierarchy vines: collection -> member, arcing gently upward
  const vines = [];
  folders.forEach((f) =>
    f.children.forEach((n) => {
      const a = positions.get(f.id);
      const b = positions.get(n.id);
      const mid = a.clone().lerp(b, 0.5);
      mid.y += a.distanceTo(b) * 0.15;
      const mesh = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 12, 0.01, 6, false),
        new THREE.MeshBasicMaterial({ color: GARDEN.stone, transparent: true, opacity: 1 })
      );
      vineGroup.add(mesh);
      vines.push({ mesh, id: n.id });
    })
  );

  // Mycelium wires: semantic edges dipping below the node plane
  const particleGeos = {
    sphere: new THREE.SphereGeometry(PARTICLE_SIZE, 6, 6),
    disc: new THREE.CylinderGeometry(PARTICLE_SIZE, PARTICLE_SIZE, PARTICLE_SIZE * 0.3, 8),
  };
  const wires = core.edges.map((e) => {
    const style = WIRES[e.kind] ?? WIRES.link;
    const a = positions.get(e.source);
    const b = positions.get(e.target);
    const id = `${e.kind}:${e.source}>${e.target}`;
    const d = a.distanceTo(b);
    const j1 = (hashRandom(id, 10) - 0.5) * d * 0.25;
    const j2 = (hashRandom(id, 11) - 0.5) * d * 0.25;
    const sag = 0.6 + d * 0.3;
    const cp1 = a
      .clone()
      .lerp(b, 0.33)
      .add(new THREE.Vector3(j1, -sag, j2));
    const cp2 = a
      .clone()
      .lerp(b, 0.66)
      .add(new THREE.Vector3(-j2, -sag, -j1));
    const curve = new THREE.CubicBezierCurve3(a, cp1, cp2, b);
    const mat = new THREE.MeshBasicMaterial({ color: style.color, transparent: true, opacity: 0.55 });
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.022, 6, false), mat);
    mesh.userData.edge = e;
    stage.edgeGroup.add(mesh);

    let arrow = null;
    if (style.arrow) {
      arrow = new THREE.Mesh(
        new THREE.ConeGeometry(0.045, 0.11, 4),
        new THREE.MeshBasicMaterial({ color: style.color, transparent: true, opacity: 0.7 })
      );
      arrow.position.copy(curve.getPointAt(0.85));
      arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), curve.getTangentAt(0.85).normalize());
      stage.edgeGroup.add(arrow);
    }

    const pMat = new THREE.MeshBasicMaterial({ color: style.color, transparent: true, opacity: PARTICLE_OPACITY });
    const particles = [];
    for (let k = 0; k < style.count; k++) {
      const pm = new THREE.Mesh(particleGeos[style.shape], pMat);
      particleGroup.add(pm);
      const trails = [];
      if (style.trail)
        for (let t = 1; t <= 3; t++) {
          const tm = new THREE.Mesh(
            particleGeos[style.shape],
            new THREE.MeshBasicMaterial({ color: style.color, transparent: true, opacity: PARTICLE_OPACITY * (1 - t * 0.25) })
          );
          tm.scale.setScalar(1 - t * 0.2);
          particleGroup.add(tm);
          trails.push({ mesh: tm, offset: t * 0.025 });
        }
      particles.push({ mesh: pm, t0: k / style.count, trails });
    }
    return { edge: e, style, curve, mesh, mat, arrow, pMat, particles, phase: hashRandom(id, 20) * Math.PI * 2 };
  });

  stage.edgeMeshes = () => wires.map((w) => w.mesh);
  stage.edgeText = (e) => `${core.byId.get(e.source).title} · ${(WIRES[e.kind] ?? WIRES.link).label} → ${core.byId.get(e.target).title}`;
  stage.baseLabels = () => (stage.pinnedId ? [] : folders.map((f) => f.id));
  stage.extraFocus = (d) => [`folder:${d.type}`];

  stage.applyStyles = () => {
    const { hoverId, pinnedId, focusIds } = stage;
    stage.meshes.forEach((mesh, id) => {
      const hot = id === hoverId || id === pinnedId;
      const lit = !focusIds || focusIds.has(id);
      mesh.visible = stage.nodeVisible(id);
      mesh.material.color.setHex(hot ? GARDEN.cream : colors.get(id));
      mesh.material.opacity = lit ? 1 : 0.18;
      mesh.scale.setScalar(hot ? 1.15 : 1);
      if (mesh.children[0]) mesh.children[0].material.opacity = lit ? 0.62 : 0.1;
    });
    vines.forEach((v) => {
      v.mesh.visible = stage.nodeVisible(v.id);
      v.mesh.material.opacity = !focusIds || focusIds.has(v.id) ? 1 : 0.15;
    });
    const particlesOn = stage.options?.particles !== false;
    wires.forEach((w) => {
      const visible = core.edgeVisible(w.edge);
      const touches = (id) => id && (w.edge.source === id || w.edge.target === id);
      w.hot = stage.hoverEdge === w.edge || touches(hoverId) || touches(pinnedId);
      w.dim = !!focusIds && !w.hot;
      w.mesh.visible = visible;
      if (w.arrow) {
        w.arrow.visible = visible;
        w.arrow.material.opacity = w.dim ? 0.1 : 0.7;
      }
      w.particles.forEach((p) => {
        p.mesh.visible = visible && particlesOn;
        p.trails.forEach((t) => (t.mesh.visible = visible && particlesOn));
      });
      w.mat.color.setHex(w.hot ? 0xffffff : w.style.color);
      w.pMat.opacity = w.dim ? 0.12 : PARTICLE_OPACITY;
    });
  };

  stage.continuous = () => !stage.still || stage.options?.particles !== false;
  stage.onFrame = (elapsed) => {
    if (!stage.still)
      stage.meshes.forEach((mesh, id) => {
        const f = floats.get(id);
        mesh.position.y = mesh.userData.baseY + Math.sin(elapsed * f.speed + f.phase) * f.amp;
      });
    const particlesOn = stage.options?.particles !== false;
    wires.forEach((w) => {
      if (!w.mesh.visible) return;
      w.mat.opacity = w.dim ? 0.06 : w.hot ? 0.9 : stage.still ? 0.45 : 0.45 + Math.sin(elapsed * 0.6 + w.phase) * 0.12;
      if (!particlesOn) return;
      const speed = PARTICLE_SPEED * w.style.speed;
      w.particles.forEach((p) => {
        let t = (((elapsed * speed + p.t0) % 1) + 1) % 1;
        if (w.style.motion === "stepping") t = Math.floor(t * 5) / 5;
        w.curve.getPointAt(t, p.mesh.position);
        p.mesh.scale.setScalar(w.style.swell ? 0.8 + Math.sin(elapsed * 2 + p.t0 * 10) * 0.3 : 1);
        p.trails.forEach((tr) => w.curve.getPointAt(Math.max(0, t - tr.offset), tr.mesh.position));
      });
    });
  };

  stage.begin();
}

// ── 3D force ────────────────────────────────────────────────────────────────

function buildForce(view, stage) {
  const { scene } = stage;
  stage.container.classList.add("sg-light");
  scene.add(new THREE.AmbientLight(0xffffff, 1.2));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(4, 8, 6);
  scene.add(key);

  const positions = layoutForce3d(core.nodes, core.edges);
  const sphere = new THREE.Box3().setFromPoints([...positions.values()]).getBoundingSphere(new THREE.Sphere());
  stage.frameScene(sphere.center, sphere.radius * 0.55, 0.35);

  const geo = new THREE.SphereGeometry(1, 20, 14);
  core.nodes.forEach((n) => {
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: BRIGHT[n.type] ?? BRIGHT.page, transparent: true, opacity: 0.92 }));
    mesh.scale.setScalar(0.35 + Math.sqrt(n.degree || 0) * 0.16);
    mesh.position.copy(positions.get(n.id));
    mesh.userData.baseScale = mesh.scale.x;
    stage.addNode(n.id, mesh, n.title);
  });

  // All edges in one LineSegments; per-vertex colours handle dimming.
  const edgeColor = new THREE.Color(getComputedStyle(core.root).getPropertyValue("--global-text-color").trim() || "#888");
  const pos = new Float32Array(core.edges.length * 6);
  const col = new Float32Array(core.edges.length * 6);
  core.edges.forEach((e, i) => {
    const a = positions.get(e.source),
      b = positions.get(e.target);
    pos.set([a.x, a.y, a.z, b.x, b.y, b.z], i * 6);
  });
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  lineGeo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const lines = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.5 }));
  stage.edgeGroup.add(lines);

  const bg = new THREE.Color(getComputedStyle(core.root).getPropertyValue("--global-bg-color").trim() || "#fff");
  const accent = new THREE.Color(getComputedStyle(core.root).getPropertyValue("--global-theme-color").trim() || "#2698ba");
  const mix = (c, t) => c.clone().lerp(bg, t);

  stage.baseLabels = () => (stage.pinnedId ? [] : core.nodes.filter((n) => n.degree >= 8).map((n) => n.id));
  stage.applyStyles = () => {
    const { hoverId, pinnedId, focusIds } = stage;
    stage.meshes.forEach((mesh, id) => {
      const hot = id === hoverId || id === pinnedId;
      mesh.visible = stage.nodeVisible(id);
      mesh.material.opacity = !focusIds || focusIds.has(id) ? 0.92 : 0.12;
      mesh.scale.setScalar(mesh.userData.baseScale * (hot ? 1.3 : 1));
      mesh.material.emissive.setHex(hot ? 0x333333 : 0x000000);
    });
    const normal = mix(edgeColor, 0.65),
      faint = mix(edgeColor, 0.95);
    core.edges.forEach((e, i) => {
      const touches = (id) => id && (e.source === id || e.target === id);
      const c = !core.edgeVisible(e) ? bg : touches(hoverId) || touches(pinnedId) ? accent : focusIds ? faint : normal;
      col.set([c.r, c.g, c.b, c.r, c.g, c.b], i * 6);
    });
    lineGeo.attributes.color.needsUpdate = true;
  };

  stage.begin();
}

/** Small O(n²) 3D force layout: Coulomb repulsion, spring edges, centre gravity. */
function layoutForce3d(nodes, edges) {
  const n = nodes.length;
  const idx = new Map(nodes.map((d, i) => [d.id, i]));
  const p = new Float64Array(n * 3);
  const v = new Float64Array(n * 3);
  const R = Math.cbrt(n) * 3;
  nodes.forEach((d, i) => {
    const th = hashRandom(d.id, 0) * Math.PI * 2;
    const ph = Math.acos(2 * hashRandom(d.id, 1) - 1);
    const r = R * (0.3 + hashRandom(d.id, 2) * 0.7);
    p.set([r * Math.sin(ph) * Math.cos(th), r * Math.sin(ph) * Math.sin(th), r * Math.cos(ph)], i * 3);
  });
  const pairs = edges.map((e) => [idx.get(e.source), idx.get(e.target), e.kind === "link" ? 0.06 : 0.03]);
  const iters = 400;
  for (let it = 0; it < iters; it++) {
    const temp = 1 - it / iters;
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const dx = p[i * 3] - p[j * 3],
          dy = p[i * 3 + 1] - p[j * 3 + 1],
          dz = p[i * 3 + 2] - p[j * 3 + 2];
        const d2 = dx * dx + dy * dy + dz * dz || 0.01;
        const d = Math.sqrt(d2);
        const f = (Math.min(30 / d2, 5) * temp) / d;
        v[i * 3] += dx * f;
        v[i * 3 + 1] += dy * f;
        v[i * 3 + 2] += dz * f;
        v[j * 3] -= dx * f;
        v[j * 3 + 1] -= dy * f;
        v[j * 3 + 2] -= dz * f;
      }
    for (const [a, b, k] of pairs) {
      const dx = p[b * 3] - p[a * 3],
        dy = p[b * 3 + 1] - p[a * 3 + 1],
        dz = p[b * 3 + 2] - p[a * 3 + 2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.01;
      const f = (k * (d - 3) * temp) / d;
      v[a * 3] += dx * f;
      v[a * 3 + 1] += dy * f;
      v[a * 3 + 2] += dz * f;
      v[b * 3] -= dx * f;
      v[b * 3 + 1] -= dy * f;
      v[b * 3 + 2] -= dz * f;
    }
    for (let i = 0; i < n * 3; i++) {
      v[i] = (v[i] - p[i] * 0.02 * temp) * 0.85;
      p[i] += v[i];
    }
  }
  return new Map(nodes.map((d, i) => [d.id, new THREE.Vector3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2])]));
}

/** Scattered dust motes for depth. */
function addDust(scene, radius, center) {
  const count = 220;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = radius * 1.4 + Math.random() * radius * 2.5;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    pos.set(
      [center.x + r * Math.sin(phi) * Math.cos(theta), center.y + r * Math.sin(phi) * Math.sin(theta) - 3, center.z + r * Math.cos(phi)],
      i * 3
    );
    const b = 0.25 + Math.random() * 0.15;
    col.set([b * 0.85, b, b * 0.75], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  scene.add(
    new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.1, vertexColors: true, transparent: true, opacity: 0.6, sizeAttenuation: true }))
  );
}

// Register last, so every class and function above is initialised before a view can start.
const core = window.SiteGraph;
if (core && !webglAvailable()) core.fallback();
if (core && webglAvailable()) {
  core.addLayout("3d", {
    label: "3D",
    order: 0,
    palette: "garden",
    hint: HINT_3D,
    info: "Collections are rings, pages are cards and tags are crystals. Vines show what belongs to what; coloured wires with flowing particles show links, tags and categories.",
    view: makeView(buildGarden),
  });
  core.addLayout("force3d", {
    label: "3D force",
    order: 1,
    hint: HINT_3D,
    info: "3D force-directed: every page, tag and category is a sphere sized by how connected it is; linked nodes pull together in space.",
    view: makeView(buildForce),
  });
}
