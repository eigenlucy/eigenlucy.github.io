// Reaction-diffusion (Gray-Scott) background.
// Run immediately — `defer` on the script tag guarantees DOM is ready.
//
// Performance: the grid lives in flat Float32Arrays with precomputed neighbour indices, and each
// frame is written into a SIM_COLS x SIM_ROWS ImageData that is scaled up with one drawImage
// (nearest-neighbour, so cells stay crisp). Same simulation and colours as before, at a small
// fraction of the main-thread cost; earlier versions allocated 30k objects per step and issued
// 30k fillRect calls per frame, which blocked the main thread for seconds on phones.
(function () {
  const canvas = document.getElementById("pde-background-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;

  // === FIXED SIMULATION GRID SIZE (in cells) ===
  const SIM_COLS = 200;
  const SIM_ROWS = 150;
  const N = SIM_COLS * SIM_ROWS;

  // Small canvas holding one pixel per cell; scaled up onto the visible canvas each frame.
  const cells = document.createElement("canvas");
  cells.width = SIM_COLS;
  cells.height = SIM_ROWS;
  const cellsCtx = cells.getContext("2d", { alpha: false });
  const image = cellsCtx.createImageData(SIM_COLS, SIM_ROWS);
  const pixels = image.data;
  for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255;

  let canvasWidth = 0;
  let canvasHeight = 0;
  let isDrawingPaused = false; // Used by resize handler
  let resizeDebounceTimer;
  const DEBOUNCE_DELAY = 100; // ms delay for redrawing after resize spam stops

  // Reaction-Diffusion parameters
  const diffusionRateA = 0.8;
  const diffusionRateB = 0.4;
  const baseFeedRate = 0.05;
  const killRate = 0.062;
  let feedRate = baseFeedRate;
  let time = 0;
  const oscillationSpeed = 0.0005;
  const oscillationAmplitude = 0.003;
  const perturbationInterval = 300; // frames
  let frameCounter = 0;

  // Grid state, indexed y * SIM_COLS + x (row-major, matching ImageData).
  let A = new Float32Array(N);
  let B = new Float32Array(N);
  let nextA = new Float32Array(N);
  let nextB = new Float32Array(N);

  // Wrap-around neighbour offsets, precomputed so the inner loop has no modulo.
  const left = new Int32Array(SIM_COLS);
  const right = new Int32Array(SIM_COLS);
  const up = new Int32Array(SIM_ROWS);
  const down = new Int32Array(SIM_ROWS);
  for (let x = 0; x < SIM_COLS; x++) {
    left[x] = (x - 1 + SIM_COLS) % SIM_COLS;
    right[x] = (x + 1) % SIM_COLS;
  }
  for (let y = 0; y < SIM_ROWS; y++) {
    up[y] = ((y - 1 + SIM_ROWS) % SIM_ROWS) * SIM_COLS;
    down[y] = ((y + 1) % SIM_ROWS) * SIM_COLS;
  }

  function sizeCanvas() {
    const newWidth = window.innerWidth;
    const newHeight = window.innerHeight;
    // Only reset canvas dimensions if they actually changed
    // (mobile browsers fire resize on scroll for the address bar)
    if (canvas.width !== newWidth || canvas.height !== newHeight) {
      canvas.width = newWidth;
      canvas.height = newHeight;
    }
    canvasWidth = newWidth;
    canvasHeight = newHeight;
    ctx.imageSmoothingEnabled = false;
  }

  function initializeGrid() {
    sizeCanvas();
    A.fill(1);
    B.fill(0);
    nextA.fill(1);
    nextB.fill(0);

    const numInitialSeeds = Math.floor(Math.random() * 3) + 2;
    const initialSeedSize = 10;
    for (let s = 0; s < numInitialSeeds; s++) {
      const seedX =
        Math.floor(Math.random() * Math.max(1, SIM_COLS - initialSeedSize * 2)) +
        Math.min(initialSeedSize - 1, Math.max(0, SIM_COLS - initialSeedSize - 1));
      const seedY =
        Math.floor(Math.random() * Math.max(1, SIM_ROWS - initialSeedSize * 2)) +
        Math.min(initialSeedSize - 1, Math.max(0, SIM_ROWS - initialSeedSize - 1));
      seedGrid(seedX, seedY, initialSeedSize, 0.7 + Math.random() * 0.2);
    }
  }

  function seedGrid(centerX, centerY, seedSize, bValue) {
    const x0 = Math.max(0, centerX - seedSize);
    const x1 = Math.min(SIM_COLS, centerX + seedSize);
    const y0 = Math.max(0, centerY - seedSize);
    const y1 = Math.min(SIM_ROWS, centerY + seedSize);
    for (let x = x0; x < x1; x++) {
      for (let y = y0; y < y1; y++) {
        B[y * SIM_COLS + x] = bValue + Math.random() * 0.1;
      }
    }
  }

  function periodicPerturbation() {
    const numPerturbations = Math.floor(Math.random() * 2) + 1;
    const perturbationSize = Math.floor(Math.random() * 4) + 4;
    for (let p = 0; p < numPerturbations; p++) {
      const randX = Math.floor(Math.random() * SIM_COLS);
      const randY = Math.floor(Math.random() * SIM_ROWS);
      seedGrid(randX, randY, perturbationSize, 0.4 + Math.random() * 0.3);
    }
  }

  function updateGrid() {
    time += oscillationSpeed;
    feedRate = baseFeedRate + Math.sin(time) * oscillationAmplitude;
    const f = feedRate;
    const kf = killRate + feedRate;
    for (let y = 0; y < SIM_ROWS; y++) {
      const row = y * SIM_COLS;
      const rowUp = up[y];
      const rowDown = down[y];
      for (let x = 0; x < SIM_COLS; x++) {
        const i = row + x;
        const l = left[x];
        const r = right[x];
        const a = A[i];
        const b = B[i];
        // 3x3 Laplacian: 0.2 for edge neighbours, 0.05 for corners, -1 centre.
        const lapA =
          0.2 * (A[row + l] + A[row + r] + A[rowUp + x] + A[rowDown + x]) +
          0.05 * (A[rowUp + l] + A[rowUp + r] + A[rowDown + l] + A[rowDown + r]) -
          a;
        const lapB =
          0.2 * (B[row + l] + B[row + r] + B[rowUp + x] + B[rowDown + x]) +
          0.05 * (B[rowUp + l] + B[rowUp + r] + B[rowDown + l] + B[rowDown + r]) -
          b;
        const reaction = a * b * b;
        const na = a + diffusionRateA * lapA - reaction + f * (1 - a);
        const nb = b + diffusionRateB * lapB + reaction - kf * b;
        nextA[i] = na < 0 ? 0 : na > 1 ? 1 : na;
        nextB[i] = nb < 0 ? 0 : nb > 1 ? 1 : nb;
      }
    }
    let t = A;
    A = nextA;
    nextA = t;
    t = B;
    B = nextB;
    nextB = t;
  }

  function drawGrid() {
    if (isDrawingPaused) return;
    const isLight = document.documentElement.getAttribute("data-theme") === "light";
    for (let i = 0, p = 0; i < N; i++, p += 4) {
      const bVal = B[i];
      if (isLight) {
        // White background, light grey diffusion cells
        const v = Math.floor(245 - 55 * bVal);
        pixels[p] = v;
        pixels[p + 1] = v;
        pixels[p + 2] = v;
      } else {
        // Black background, muted cyan-grey diffusion cells
        pixels[p] = Math.floor(20 + bVal * 35);
        const gb = Math.floor(20 + bVal * 70);
        pixels[p + 1] = gb;
        pixels[p + 2] = gb;
      }
    }
    cellsCtx.putImageData(image, 0, 0);
    ctx.drawImage(cells, 0, 0, canvasWidth, canvasHeight);
  }

  let lastFrameTime = 0;
  let frameInterval = 50;
  let simulationStepsPerFrame = 2;
  let isAnimating = false;
  let animationFrameId = null;
  let staticMode = false; // reduced motion, or a page with its own heavy WebGL views

  // Expose speed control for settings.js
  window.setPDEHighEntropy = function (enabled) {
    if (enabled) {
      simulationStepsPerFrame = 20;
      frameInterval = 16;
    } else {
      simulationStepsPerFrame = 2;
      frameInterval = 50;
    }
  };
  if (localStorage.getItem("setting-high-entropy") === "true") {
    window.setPDEHighEntropy(true);
  }

  function animate(currentTime) {
    isAnimating = true;
    animationFrameId = requestAnimationFrame(animate);
    if (isDrawingPaused) return;

    const elapsed = currentTime - lastFrameTime;
    if (elapsed > frameInterval) {
      lastFrameTime = currentTime - (elapsed % frameInterval);
      for (let i = 0; i < simulationStepsPerFrame; i++) updateGrid();
      frameCounter++;
      if (frameCounter >= perturbationInterval) {
        periodicPerturbation();
        frameCounter = 0;
      }
      drawGrid();
    }
  }

  function startAnimation() {
    if (!isAnimating && (!motionQuery || !motionQuery.matches)) {
      isDrawingPaused = false;
      animate(performance.now());
    }
  }

  function drawStaticPattern() {
    initializeGrid();
    for (let k = 0; k < 100; k++) updateGrid();
    drawGrid();
  }

  function handleResize() {
    isDrawingPaused = true;
    sizeCanvas();
    clearTimeout(resizeDebounceTimer);
    resizeDebounceTimer = setTimeout(() => {
      isDrawingPaused = false;
      if (isAnimating) {
        drawGrid(); // Redraw immediately
      } else if (staticMode) {
        drawGrid(); // Keep the same still frame at the new size
      } else {
        startAnimation();
      }
    }, DEBOUNCE_DELAY);
  }

  window.addEventListener("resize", handleResize);

  initializeGrid();
  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  // Pages with their own WebGL views (knowledge graph, KiCanvas, 3D models) get a still frame:
  // redrawing a full-screen canvas 20x a second alongside them is what made phones crawl.
  const heavyPage = document.querySelector("#site-graph, kicanvas-embed, model-viewer");
  staticMode = (motionQuery && motionQuery.matches) || !!heavyPage;
  if (staticMode) {
    drawStaticPattern();
    // The still frame isn't redrawn by the animation loop, so follow light/dark switches here.
    new MutationObserver(drawGrid).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  } else {
    startAnimation();
  }
})();
