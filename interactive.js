/*
 * Interactive ASCII Moon & Earth Story Engine
 * Exact 120x72 Consolas Bold grid (1080x1080) matching moon_earth_ascii.mp4 v3:
 *
 * States:
 *   intro         (0.0s .. 6.0s) : Peaceful rotating muted Earth + golden ribbon + two seated figures
 *   offer_rose    (6.0s .. 7.8s) : Left figure extends arm offering a glowing ASCII rose
 *   waiting       (hold)         : Holds until user clicks the glowing ASCII rose
 *   take_rose     (0.0s .. 1.6s) : Right figure reaches out, takes the rose, brings it close
 *   smell_rose    (1.6s .. 4.7s) : She lifts the rose to her face and smells it
 *   butterfly     (scenes.js)    : A blue butterfly visits the rose, then turns the whole scene into light dust
 *   done          (hold)         : scenes.js continues with the same butterfly (bouquet -> heart -> lilies -> letter -> names)
 */

(() => {
  "use strict";

  // -------------------------------------------------------------------------
  // Grid & Visual Constants
  // -------------------------------------------------------------------------
  const W = 1080;
  const H = 1080;
  const CELL_W = 9;
  const TOUCH = window.matchMedia("(hover: none), (pointer: coarse)").matches; // telefon / tablet
  const CELL_H = 15;
  const COLS = W / CELL_W; // 120
  const ROWS = H / CELL_H; // 72

  const ASCII_RAMP = " .'`^\",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";
  const BAYER_4X4 = [
    0 / 16,  8 / 16,  2 / 16, 10 / 16,
    12 / 16, 4 / 16, 14 / 16,  6 / 16,
    3 / 16, 11 / 16,  1 / 16,  9 / 16,
    15 / 16, 7 / 16, 13 / 16,  5 / 16,
  ];

  // Earth geometry matching v3 1:1
  const E_CX = 0.50;
  const E_CY = 0.375;
  const E_R = 0.365;
  const HORIZON_Y = 0.778;

  // Figure centers matching v3 1:1
  const D_CX = 0.405;
  const L_CX = 0.592;

  // State timing constants (seconds)
  const T_OFFER_START = 6.0;
  const T_OFFER_DUR = 1.8;
  const T_TAKE_DUR = 1.6;
  const T_SMELL_END = 4.7;    // Lucy gülü koklar, sonra mavi kelebek gelir

  // Utility helpers
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (x) => {
    const t = clamp(x, 0, 1);
    return t * t * (3 - 2 * t);
  };
  const easeInOutCubic = (x) => {
    const t = clamp(x, 0, 1);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  };

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // -------------------------------------------------------------------------
  // Periodic 3D value noise / fBM for seamless rotating Earth
  // -------------------------------------------------------------------------
  function hash3(ix, iy, iz, seed) {
    let n = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647) + Math.imul(seed, 1442695041)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177) | 0;
    n = (n ^ (n >>> 16)) >>> 0;
    return n / 4294967296;
  }

  function noise3(x, y, z, seed) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fy = y - iy;
    const fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const uz = fz * fz * (3 - 2 * fz);

    const c000 = hash3(ix, iy, iz, seed);
    const c100 = hash3(ix + 1, iy, iz, seed);
    const c010 = hash3(ix, iy + 1, iz, seed);
    const c110 = hash3(ix + 1, iy + 1, iz, seed);
    const c001 = hash3(ix, iy, iz + 1, seed);
    const c101 = hash3(ix + 1, iy, iz + 1, seed);
    const c011 = hash3(ix, iy + 1, iz + 1, seed);
    const c111 = hash3(ix + 1, iy + 1, iz + 1, seed);

    const x00 = c000 + (c100 - c000) * ux;
    const x10 = c010 + (c110 - c010) * ux;
    const x01 = c001 + (c101 - c001) * ux;
    const x11 = c011 + (c111 - c011) * ux;
    const y0 = x00 + (x10 - x00) * uy;
    const y1 = x01 + (x11 - x01) * uy;
    return y0 + (y1 - y0) * uz;
  }

  function fbm3(x, y, z, octaves, seed) {
    let val = 0;
    let amp = 0.5;
    let freq = 1;
    let norm = 0;
    for (let o = 0; o < octaves; o++) {
      val += amp * noise3(x * freq, y * freq, z * freq, seed + o * 31);
      norm += amp;
      freq *= 2.05;
      amp *= 0.5;
    }
    return val / norm;
  }

  // -------------------------------------------------------------------------
  // Main App Class
  // -------------------------------------------------------------------------
  class AsciiMoonApp {
    constructor(canvas, ui) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d", { alpha: false });
      this.ui = ui;

      // Offscreen scene canvas + small bloom buffer for crisp OLED glow
      this.sceneCanvas = document.createElement("canvas");
      this.sceneCanvas.width = W;
      this.sceneCanvas.height = H;
      this.sctx = this.sceneCanvas.getContext("2d", { alpha: false });

      this.bloomCanvas = document.createElement("canvas");
      this.bloomCanvas.width = 270;
      this.bloomCanvas.height = 270;
      this.bctx = this.bloomCanvas.getContext("2d");

      // Grid buffers
      const N = ROWS * COLS;
      this.pxX = new Float32Array(N);
      this.pxY = new Float32Array(N);
      this.lum = new Float32Array(N);
      this.rBuf = new Float32Array(N);
      this.gBuf = new Float32Array(N);
      this.bBuf = new Float32Array(N);
      this.charBuf = new Array(N).fill(" ");

      // Precomputed sphere & scene masks
      this.earthMask = new Uint8Array(N);
      this.earthDist = new Float32Array(N);
      this.nx = new Float32Array(N);
      this.ny = new Float32Array(N);
      this.nz = new Float32Array(N);
      this.tx = new Float32Array(N);
      this.ty = new Float32Array(N);
      this.tz = new Float32Array(N);
      this.sunDiff = new Float32Array(N);
      this.crescent = new Float32Array(N);
      this.topFade = new Float32Array(N);
      this.atmoRim = new Float32Array(N);
      this.earthHalo = new Float32Array(N);

      this.floorMask = new Uint8Array(N);
      this.floorLum = new Float32Array(N);
      this.floorShadow = new Float32Array(N);

      this.davidMask = new Float32Array(N);
      this.davidLum = new Float32Array(N);
      this.davidRim = new Float32Array(N);
      this.davidVol = new Float32Array(N);
      this.davidTop = new Float32Array(N);
      this.davidSpine = new Float32Array(N);
      this.davidHead = new Float32Array(N);
      this.davidEdge = new Float32Array(N);
      this.davidAccent = new Float32Array(N);

      this.lucyMask = new Float32Array(N);
      this.lucyLum = new Float32Array(N);
      this.lucyRim = new Float32Array(N);
      this.lucyVol = new Float32Array(N);
      this.lucyTop = new Float32Array(N);
      this.lucyHead = new Float32Array(N);
      this.lucyBlue = new Float32Array(N);
      this.sepHalo = new Float32Array(N);

      this.isSilhouette = new Uint8Array(N);
      this.bayer = new Float32Array(N);

      // Equirectangular seamless Earth textures
      this.texW = 256;
      this.texH = 128;
      this.texR = new Float32Array(this.texW * this.texH);
      this.texG = new Float32Array(this.texW * this.texH);
      this.texB = new Float32Array(this.texW * this.texH);
      this.texCloud = new Float32Array(this.texW * this.texH);
      this.texCity = new Float32Array(this.texW * this.texH);

      // Interactive state
      this.state = "intro";
      this.paused = false;
      this.worldTime = 0;      // Continuous clock for Earth, stars, ribbons
      this.stateTime = 0;      // Time inside post-click sequence
      this.rosePos = { x: D_CX + 0.04, y: 0.720 };
      this.roseHover = false;
      this.sparkParticles = [];
      this.stars = [];
      this.goneAt = new Float32Array(N).fill(-1); // kelebeğin sildiği hücreler
      this.cellRnd = Float32Array.from({ length: N }, () => Math.random());
      this.lastFrameTs = null;
      this.muted = false;
      this.tracks = [ui.audio, ui.audio2];
      this.track = 0;
      this.gain = [1, 0];
      this.hushed = false;     // kelebek geçişindeki kısa sessizlik
      this.onTransitionReady = null; // Ready hook for next video scene!

      this._buildGrid();
      this._buildEarthTextures();
      this._buildFloor();
      this._buildFigures();
      this._buildStars();
      this._bindEvents();
      this._updateUI();
    }

    // -----------------------------------------------------------------------
    // Precomputation
    // -----------------------------------------------------------------------
    _buildGrid() {
      const tilt = (16 * Math.PI) / 180;
      const ct = Math.cos(tilt);
      const st = Math.sin(tilt);

      let lx = 0.14, ly = 0.78, lz = 0.60;
      const ln = Math.hypot(lx, ly, lz);
      lx /= ln; ly /= ln; lz /= ln;

      for (let r = 0; r < ROWS; r++) {
        const y = (r + 0.5) / ROWS;
        for (let c = 0; c < COLS; c++) {
          const idx = r * COLS + c;
          const x = (c + 0.5) / COLS;
          this.pxX[idx] = x;
          this.pxY[idx] = y;
          this.bayer[idx] = BAYER_4X4[(r & 3) * 4 + (c & 3)];

          const dx = x - E_CX;
          const dy = y - E_CY;
          const d = Math.hypot(dx, dy) / E_R;
          this.earthDist[idx] = d;

          if (d <= 1.0) {
            this.earthMask[idx] = 1;
            const nx = dx / E_R;
            const ny = dy / E_R;
            const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
            this.nx[idx] = nx;
            this.ny[idx] = ny;
            this.nz[idx] = nz;
            this.tx[idx] = nx * ct - ny * st;
            this.ty[idx] = nx * st + ny * ct;
            this.tz[idx] = nz;

            const ndotl = nx * lx + ny * ly + nz * lz;
            this.sunDiff[idx] = smoothstep((ndotl + 0.32) / 0.92);
            const cBand = smoothstep((ny + 0.18) / 0.85);
            this.crescent[idx] = cBand * (0.55 + 0.45 * nz);
            this.topFade[idx] = smoothstep((y - 0.06) / 0.25);
            this.atmoRim[idx] = Math.pow(clamp(1 - nz, 0, 1), 2.4) * (0.28 + 0.72 * cBand);
            if (this.atmoRim[idx] > 0.12) this.isSilhouette[idx] = 1;
          } else {
            const ring = Math.exp(-Math.pow((d - 1.0) / 0.045, 2));
            const lowerW = smoothstep((y - 0.30) / 0.36);
            this.earthHalo[idx] = ring * (0.25 + 0.75 * lowerW);
            if (this.earthHalo[idx] > 0.05) this.isSilhouette[idx] = 1;
          }
        }
      }
    }

    _buildEarthTextures() {
      const rng = mulberry32(42);
      const cityRaw = new Float32Array(this.texW * this.texH);
      for (let j = 0; j < this.texH; j++) {
        const lat = ((j / (this.texH - 1)) - 0.5) * Math.PI;
        const cl = Math.cos(lat);
        const sy = Math.sin(lat);
        for (let i = 0; i < this.texW; i++) {
          const lon = (i / this.texW) * Math.PI * 2;
          const sx = cl * Math.cos(lon);
          const sz = cl * Math.sin(lon);
          const idx = j * this.texW + i;

          const wx = fbm3(sx * 1.4, sy * 1.4, sz * 1.4, 3, 11) - 0.5;
          const wy = fbm3(sx * 1.4, sy * 1.4, sz * 1.4, 3, 29) - 0.5;
          const cont = fbm3(sx * 1.9 + wx * 0.65, sy * 1.9 + wy * 0.55, sz * 1.9 + wx * 0.45, 4, 7);
          const relief = fbm3(sx * 5.0, sy * 5.0, sz * 5.0, 2, 53);
          const land = smoothstep((cont - 0.46) / 0.14);

          const desert = smoothstep((Math.abs(sy) - 0.08) / 0.35) * (1 - smoothstep((Math.abs(sy) - 0.55) / 0.25));
          const temp = 1 - desert;
          const lr = 0.42 + 0.42 * desert + 0.14 * relief;
          const lg = 0.52 * temp + 0.54 * desert + 0.12 * relief;
          const lb = 0.22 + 0.06 * desert + 0.08 * relief;

          const depth = clamp((0.50 - cont) * 3.0, 0, 1);
          const or = 0.06 + 0.10 * (1 - depth);
          const og = 0.22 + 0.24 * (1 - depth);
          const ob = 0.62 + 0.28 * (1 - depth);

          const ice = smoothstep((Math.abs(sy) - 0.72) / 0.18);
          let r = lerp(or, lr, land);
          let g = lerp(og, lg, land);
          let b = lerp(ob, lb, land);
          r = lerp(r, 0.85, ice);
          g = lerp(g, 0.89, ice);
          b = lerp(b, 0.96, ice);

          this.texR[idx] = r;
          this.texG[idx] = g;
          this.texB[idx] = b;

          // Swirling clouds
          const cw1 = fbm3(sx * 1.8, sy * 2.4, sz * 1.8, 2, 71) - 0.5;
          const cw2 = fbm3(sx * 1.8, sy * 2.4, sz * 1.8, 2, 97) - 0.5;
          let cld = fbm3(sx * 2.7 + cw1 * 1.15, sy * 3.6 + cw2 * 0.75, sz * 2.7 + cw1 * 0.95, 4, 113);
          cld = smoothstep((cld - 0.44) / 0.24) * (0.78 + 0.22 * Math.cos(sy * 5.2 + cw1 * 2.2));
          this.texCloud[idx] = clamp(cld, 0, 1);

          const coastal = land * (1 - smoothstep((cont - 0.55) / 0.15));
          cityRaw[idx] = (rng() > 0.98 && coastal > 0.2) ? 1.0 : 0.0;
        }
      }
      // Soft blur on city lights
      for (let j = 1; j < this.texH - 1; j++) {
        for (let i = 0; i < this.texW; i++) {
          let sum = 0;
          for (let dj = -1; dj <= 1; dj++) {
            for (let di = -1; di <= 1; di++) {
              const ii = (i + di + this.texW) % this.texW;
              sum += cityRaw[(j + dj) * this.texW + ii];
            }
          }
          this.texCity[j * this.texW + i] = clamp((sum / 9) * 3.2, 0, 1);
        }
      }
    }

    _buildFloor() {
      for (let idx = 0; idx < ROWS * COLS; idx++) {
        const x = this.pxX[idx];
        const y = this.pxY[idx];
        const ridge = 0.005 * Math.sin(x * 11 + 0.4) + 0.003 * Math.sin(x * 23 - 1.2) + 0.002 * Math.cos(x * 41 + 0.8);
        const hy = HORIZON_Y + ridge;
        if (y >= hy) {
          this.floorMask[idx] = 1;
          const depth = clamp((y - hy) / 0.16, 0, 1);
          const env = Math.exp(-Math.pow((depth - 0.28) / 0.28, 2));
          const c1 = Math.exp(-Math.pow((x - 0.22) / 0.11, 2) - Math.pow((depth - 0.30) / 0.11, 2));
          const c2 = Math.exp(-Math.pow((x - 0.50) / 0.15, 2) - Math.pow((depth - 0.26) / 0.13, 2));
          const c3 = Math.exp(-Math.pow((x - 0.78) / 0.12, 2) - Math.pow((depth - 0.32) / 0.12, 2));
          const tex = 0.52 + 0.34 * Math.sin(x * 58 + depth * 18) * Math.cos(depth * 28) + 0.34 * c1 + 0.42 * c2 + 0.32 * c3;
          const hLine = Math.exp(-Math.pow((depth - 0.03) / 0.042, 2)) * 0.78;
          const edgeV = smoothstep((x - 0.01) / 0.08) * smoothstep((0.99 - x) / 0.08);
          const botF = smoothstep((0.955 - y) / 0.08);
          this.floorLum[idx] = clamp((0.72 * env * clamp(tex, 0.28, 1.25) + hLine) * edgeV * botF, 0, 1);

          const sd = Math.exp(-Math.pow((x - 0.405) / 0.068, 2) - Math.pow((depth - 0.10) / 0.10, 2));
          const sl = Math.exp(-Math.pow((x - 0.595) / 0.060, 2) - Math.pow((depth - 0.10) / 0.10, 2));
          this.floorShadow[idx] = clamp(1 - 0.45 * Math.max(sd, sl), 0.35, 1);
        }
      }
    }

    _buildFigures() {
      const ellipse = (x, y, cx, cy, rx, ry) => Math.pow((x - cx) / rx, 2) + Math.pow((y - cy) / ry, 2) <= 1;
      const trap = (x, y, cx, topY, botY, topW, botW, curve) => {
        if (y < topY || y > botY) return false;
        const t = clamp((y - topY) / Math.max(botY - topY, 1e-4), 0, 1);
        let hw = (topW + (botW - topW) * Math.pow(t, 0.72)) * 0.5;
        if (t < 0.22) hw *= 0.58 + 0.42 * Math.sqrt(clamp(t / 0.22, 0, 1));
        return Math.abs(x - (cx + curve * t)) <= hw;
      };

      const dIn = (x, y) =>
        trap(x, y, D_CX, 0.672, 0.786, 0.098, 0.142, -0.002) ||
        ellipse(x, y, D_CX + 0.002, 0.664, 0.022, 0.020) ||
        ellipse(x, y, D_CX + 0.003, 0.625, 0.034, 0.036) ||
        ellipse(x, y, D_CX - 0.052, 0.730, 0.024, 0.052) ||
        ellipse(x, y, D_CX + 0.052, 0.730, 0.022, 0.050) ||
        ellipse(x, y, D_CX - 0.002, 0.788, 0.072, 0.020);

      const lIn = (x, y) =>
        trap(x, y, L_CX, 0.684, 0.786, 0.084, 0.124, 0.002) ||
        ellipse(x, y, L_CX - 0.002, 0.676, 0.019, 0.018) ||
        ellipse(x, y, L_CX - 0.004, 0.640, 0.031, 0.033) ||
        ellipse(x, y, L_CX - 0.044, 0.735, 0.020, 0.047) ||
        ellipse(x, y, L_CX + 0.045, 0.734, 0.021, 0.048) ||
        ellipse(x, y, L_CX + 0.002, 0.788, 0.062, 0.019);

      // Supersampled mask + edge distance for crisp shading
      const sampleMask = (fn, x, y) => {
        let hit = 0;
        const dx = 0.5 / (COLS * 2);
        const dy = 0.5 / (ROWS * 2);
        for (let sy = -1; sy <= 1; sy += 2) {
          for (let sx = -1; sx <= 1; sx += 2) {
            if (fn(x + sx * dx, y + sy * dy)) hit++;
          }
        }
        return hit / 4;
      };

      // Distance estimate from outer contour
      const distOut = (fn, x, y) => {
        const rings = [0.006, 0.012, 0.020, 0.030];
        for (let ri = 0; ri < rings.length; ri++) {
          const rad = rings[ri];
          for (let a = 0; a < 8; a++) {
            const ang = (a * Math.PI) / 4;
            if (!fn(x + Math.cos(ang) * rad, y + Math.sin(ang) * rad)) return ri;
          }
        }
        return 4;
      };

      for (let idx = 0; idx < ROWS * COLS; idx++) {
        const x = this.pxX[idx];
        const y = this.pxY[idx];

        const dm = sampleMask(dIn, x, y);
        const lm = sampleMask(lIn, x, y);
        this.davidMask[idx] = dm;
        this.lucyMask[idx] = lm;

        // Separation halo on Earth behind both figures
        if (dm < 0.2 && lm < 0.2 && y < HORIZON_Y) {
          const nearD = dIn(x - 0.015, y) || dIn(x + 0.015, y) || dIn(x, y - 0.018) || dIn(x, y + 0.018) ||
                        dIn(x - 0.022, y - 0.020) || dIn(x + 0.022, y - 0.020);
          const nearL = lIn(x - 0.015, y) || lIn(x + 0.015, y) || lIn(x, y - 0.018) || lIn(x, y + 0.018) ||
                        lIn(x - 0.022, y - 0.020) || lIn(x + 0.022, y - 0.020);
          if (nearD || nearL) {
            this.sepHalo[idx] = 0.72 * smoothstep((HORIZON_Y - y) / 0.03);
          }
        }

        if (dm > 0.05) {
          const dd = distOut(dIn, x, y);
          const rim = Math.exp(-Math.pow((dd - 0.4) / 1.35, 2));
          const dxn = Math.abs(x - D_CX) / 0.068;
          const vol = clamp(0.28 + 0.58 * Math.pow(clamp(dxn, 0, 1), 1.35), 0, 1);
          const topW = smoothstep((0.755 - y) / 0.13);
          const ty = clamp((y - 0.60) / 0.20, 0, 1);
          const folds = 0.16 * Math.sin((x - D_CX) * 155 + ty * 6.5) * (0.45 + 0.55 * vol);
          const spine = 0.22 * Math.exp(-Math.pow((x - D_CX) / 0.018, 2)) * smoothstep((y - 0.67) / 0.04);
          this.davidRim[idx] = rim;
          this.davidVol[idx] = vol;
          this.davidTop[idx] = topW;
          this.davidSpine[idx] = spine;
          this.davidLum[idx] = clamp(0.26 + 0.62 * rim + 0.26 * vol + 0.20 * topW + folds - spine, 0.18, 1.05);
          this.davidHead[idx] = ellipse(x, y, D_CX + 0.003, 0.625, 0.034, 0.036) ? 1 : 0;
          this.davidEdge[idx] = Math.max(smoothstep((x - (D_CX - 0.010)) / 0.060), smoothstep(((D_CX + 0.010) - x) / 0.060));
          const dty = clamp((y - 0.66) / 0.14, 0, 1);
          this.davidAccent[idx] = clamp(0.5 + 0.5 * Math.sin((x - D_CX) * 115 - dty * 5.2), 0, 1);
          if (rim > 0.42) this.isSilhouette[idx] = 1;
        }

        if (lm > 0.05) {
          const ld = distOut(lIn, x, y);
          const rim = Math.exp(-Math.pow((ld - 0.4) / 1.35, 2));
          const dxn = Math.abs(x - L_CX) / 0.062;
          const vol = clamp(0.28 + 0.58 * Math.pow(clamp(dxn, 0, 1), 1.35), 0, 1);
          const topW = smoothstep((0.755 - y) / 0.13);
          const ty = clamp((y - 0.61) / 0.19, 0, 1);
          const folds = 0.16 * Math.sin((x - L_CX) * 155 + ty * 6.5) * (0.45 + 0.55 * vol);
          const spine = 0.20 * Math.exp(-Math.pow((x - L_CX) / 0.016, 2)) * smoothstep((y - 0.68) / 0.04);
          this.lucyRim[idx] = rim;
          this.lucyVol[idx] = vol;
          this.lucyTop[idx] = topW;
          this.lucyLum[idx] = clamp(0.28 + 0.62 * rim + 0.26 * vol + 0.20 * topW + folds - spine, 0.20, 1.05);
          this.lucyHead[idx] = ellipse(x, y, L_CX - 0.004, 0.640, 0.031, 0.033) ? 1 : 0;
          this.lucyBlue[idx] = smoothstep((x - (L_CX - 0.012)) / 0.056);
          if (rim > 0.42) this.isSilhouette[idx] = 1;
        }
      }
    }

    _buildStars() {
      const rng = mulberry32(1337);
      const chars = "ijvxzrt][}{)(;:,.'~^*+?/|\\I1l";
      this.stars = [];
      for (let i = 0; i < 95; i++) {
        const r = 1 + Math.floor(rng() * (ROWS * 0.62 - 1));
        const c = 1 + Math.floor(rng() * (COLS - 2));
        const xn = (c + 0.5) / COLS;
        const yn = (r + 0.5) / ROWS;
        const d = Math.hypot(xn - E_CX, yn - E_CY) / E_R;
        if (d < 0.92 && yn > 0.23) continue;
        const tintRoll = rng();
        this.stars.push({
          r, c,
          ch: chars[Math.floor(rng() * chars.length)],
          phase: rng() * Math.PI * 2,
          speed: 0.9 + rng() * 1.9,
          driftY: -0.18 + rng() * 0.30,
          base: 0.34 + rng() * 0.58,
          tint: tintRoll < 0.6 ? "w" : tintRoll < 0.8 ? "b" : "y",
        });
      }
    }

    _sampleEarth(tSec) {
      const lonE = -tSec * 0.28;
      const lonC = -tSec * 0.35;
      const tw = this.texW;
      const th = this.texH;
      const twoPi = Math.PI * 2;

      for (let idx = 0; idx < ROWS * COLS; idx++) {
        if (!this.earthMask[idx]) {
          // Subtle atmospheric halo outside sphere
          const h = this.earthHalo[idx];
          this.rBuf[idx] = 0.48 * h * 0.22;
          this.gBuf[idx] = 0.58 * h * 0.22;
          this.bBuf[idx] = 0.74 * h * 0.22;
          this.lum[idx] = 0.299 * this.rBuf[idx] + 0.587 * this.gBuf[idx] + 0.114 * this.bBuf[idx];
          continue;
        }

        const tx = this.tx[idx], ty = this.ty[idx], tz = this.tz[idx];
        const lat = Math.asin(clamp(ty, -1, 1));
        const v = clamp(((lat / Math.PI) + 0.5) * (th - 1), 0, th - 1.001);
        const v0 = Math.floor(v);
        const fv = v - v0;
        const v1 = Math.min(th - 1, v0 + 1);

        const baseLon = Math.atan2(tz, tx);
        let ue = ((baseLon + lonE) % twoPi);
        if (ue < 0) ue += twoPi;
        ue = (ue / twoPi) * tw;
        const ue0 = Math.floor(ue) % tw;
        const ue1 = (ue0 + 1) % tw;
        const fue = ue - Math.floor(ue);

        let uc = ((baseLon + lonC) % twoPi);
        if (uc < 0) uc += twoPi;
        uc = (uc / twoPi) * tw;
        const uc0 = Math.floor(uc) % tw;
        const uc1 = (uc0 + 1) % tw;
        const fuc = uc - Math.floor(uc);

        const i00 = v0 * tw + ue0, i10 = v0 * tw + ue1, i01 = v1 * tw + ue0, i11 = v1 * tw + ue1;
        const sr = lerp(lerp(this.texR[i00], this.texR[i10], fue), lerp(this.texR[i01], this.texR[i11], fue), fv);
        const sg = lerp(lerp(this.texG[i00], this.texG[i10], fue), lerp(this.texG[i01], this.texG[i11], fue), fv);
        const sb = lerp(lerp(this.texB[i00], this.texB[i10], fue), lerp(this.texB[i01], this.texB[i11], fue), fv);
        const city = lerp(lerp(this.texCity[i00], this.texCity[i10], fue), lerp(this.texCity[i01], this.texCity[i11], fue), fv);

        const c00 = v0 * tw + uc0, c10 = v0 * tw + uc1, c01 = v1 * tw + uc0, c11 = v1 * tw + uc1;
        const cld = lerp(lerp(this.texCloud[c00], this.texCloud[c10], fuc), lerp(this.texCloud[c01], this.texCloud[c11], fuc), fv);

        // Silver-white clouds blended softly
        let r = lerp(sr, 0.84, cld * 0.80);
        let g = lerp(sg, 0.86, cld * 0.80);
        let b = lerp(sb, 0.90, cld * 0.80);

        // Muted atmospheric palette (v3) so both figures + golden ribbon + rose pop!
        const gray = 0.299 * r + 0.587 * g + 0.114 * b;
        r = gray * 0.42 + r * 0.58;
        g = gray * 0.42 + g * 0.58;
        b = gray * 0.42 + b * 0.58;

        const sd = this.sunDiff[idx];
        const lit = clamp(0.17 + 0.58 * Math.pow(sd, 0.92) + 0.20 * this.crescent[idx], 0, 0.80);
        const nw = clamp(1 - sd, 0, 1);
        r *= lerp(1, 1.14, nw * 0.36) * lit;
        g *= lerp(1, 0.80, nw * 0.36) * lit;
        b *= lerp(1, 0.62, nw * 0.36) * lit;

        const cg = city * nw * 0.42 * this.topFade[idx];
        r += cg;
        g += cg * 0.78;
        b += cg * 0.25;

        const rim = this.atmoRim[idx] * 0.30;
        r += 0.46 * rim;
        g += 0.66 * rim;
        b += 0.86 * rim;

        const fade = this.topFade[idx];
        r *= fade; g *= fade; b *= fade;

        this.rBuf[idx] = r;
        this.gBuf[idx] = g;
        this.bBuf[idx] = b;
        this.lum[idx] = clamp(0.299 * r + 0.587 * g + 0.114 * b, 0, 1);
      }
    }

    _applyYellowRibbons(tSec) {
      // Exact v3 ribbons — occasional passes looping gracefully every 14.5s while waiting!
      const lt = tSec % 14.5;
      const ribbons = [
        [2.5, 5.1, 0.08, -0.22, 0.056, 1.00, 0.16, false],
        [7.8, 10.1, -0.04, 0.24, 0.044, 0.94, -0.15, true],
        [11.8, 13.9, 0.03, -0.16, 0.050, 0.98, 0.14, false],
      ];

      let globalFlash = 0;
      const activeRibs = [];
      for (const rb of ribbons) {
        if (lt >= rb[0] && lt <= rb[1]) {
          const p = (lt - rb[0]) / (rb[1] - rb[0]);
          const env = Math.pow(Math.sin(p * Math.PI), 0.72);
          globalFlash = Math.max(globalFlash, env * rb[5]);
          activeRibs.push({ rb, p, env });
        }
      }
      if (!activeRibs.length) return 0;

      const rChars = ["=", "#", "$", "~"];
      for (let idx = 0; idx < ROWS * COLS; idx++) {
        if (!this.earthMask[idx]) continue;
        const nx = this.nx[idx], ny = this.ny[idx], nz = this.nz[idx];
        let bestInt = 0, bestHead = 0;

        for (const { rb, p, env } of activeRibs) {
          const [, , yOff, tilt, width, bright, curveAmp, twin] = rb;
          const ct = Math.cos(tilt), st = Math.sin(tilt);
          const rx = nx * ct - ny * st;
          const ry = nx * st + ny * ct;
          const arcY = yOff + curveAmp * (1 - rx * rx) - 0.08 * rx * rx;
          const dist = Math.abs(ry - arcY);
          let band = Math.exp(-Math.pow(dist / width, 2));
          if (twin) {
            const dist2 = Math.abs(ry - (arcY + width * 2.1));
            band = Math.max(band, 0.65 * Math.exp(-Math.pow(dist2 / (width * 0.55), 2)));
          }
          const headX = -1.30 + 2.60 * smoothstep(p);
          const dx = rx - headX;
          const along = dx > 0 ? Math.exp(-Math.pow(dx / 0.18, 2)) : Math.exp(-Math.pow(dx / 0.68, 2));
          const head = Math.exp(-Math.pow(dx / 0.09, 2)) * Math.exp(-Math.pow(dist / (width * 0.75), 2));
          const limb = Math.pow(clamp(nz, 0, 1), 0.35);

          bestInt = Math.max(bestInt, band * along * env * bright * limb);
          bestHead = Math.max(bestHead, head * env * bright * limb);
        }

        if (bestInt > 0.02 || bestHead > 0.02) {
          const rw = clamp(bestInt * 1.15, 0, 1);
          const hw = clamp(bestHead * 1.25, 0, 1);
          let r = this.rBuf[idx], g = this.gBuf[idx], b = this.bBuf[idx];
          r = r * (1 - rw * 0.88) + 1.00 * (rw * 1.02);
          g = g * (1 - rw * 0.88) + 0.84 * (rw * 1.02);
          b = b * (1 - rw * 0.88) + 0.02 * (rw * 1.02);

          r = r * (1 - hw * 0.65) + 1.00 * (hw * 0.85);
          g = g * (1 - hw * 0.65) + 0.95 * (hw * 0.85);
          b = b * (1 - hw * 0.65) + 0.18 * (hw * 0.85);

          this.rBuf[idx] = r;
          this.gBuf[idx] = g;
          this.bBuf[idx] = b;
          this.lum[idx] = Math.max(this.lum[idx], clamp(bestInt * 0.98 + bestHead * 0.40, 0, 1));

          if (bestHead > 0.24) {
            this.charBuf[idx] = "@";
          } else if (bestInt > 0.18) {
            const ph = (Math.floor(this.pxX[idx] * 42 - tSec * 18) % 4 + 4) % 4;
            this.charBuf[idx] = rChars[ph];
          }
        }
      }
      return globalFlash;
    }

    _drawAsciiSegment(x0, y0, x1, y1, ch, col, thick = 1) {
      const steps = Math.max(1, Math.ceil(Math.hypot((x1 - x0) * COLS, (y1 - y0) * ROWS) * 1.5));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = lerp(x0, x1, t);
        const y = lerp(y0, y1, t);
        const cc = Math.floor(x * COLS);
        const rr = Math.floor(y * ROWS);
        for (let dy = 0; dy < thick; dy++) {
          const r2 = rr + dy;
          if (r2 < 0 || r2 >= ROWS || cc < 0 || cc >= COLS) continue;
          const idx = r2 * COLS + cc;
          this.charBuf[idx] = ch;
          this.rBuf[idx] = col[0];
          this.gBuf[idx] = col[1];
          this.bBuf[idx] = col[2];
          this.lum[idx] = Math.max(this.lum[idx], 0.85);
        }
      }
    }

    _drawAsciiRose(cx, cy, scale, tSec, hoverGlow, alpha = 1.0) {
      if (alpha <= 0.02) return;
      const bob = Math.sin(tSec * 2.8) * 0.003;
      const ry = cy + bob;

      // Crisp ASCII rose pixel blueprint centered at bloom (row 0, col 0)
      // Petals: crimson/scarlet/pink; Stem & leaves: bright emerald green
      const pattern = [
        { dc:  0, dr: -1, ch: "@", col: [1.00, 0.22, 0.42] },
        { dc: -1, dr: -1, ch: "(", col: [0.95, 0.14, 0.34] },
        { dc:  1, dr: -1, ch: ")", col: [0.95, 0.14, 0.34] },
        { dc: -1, dr:  0, ch: "%", col: [0.88, 0.10, 0.28] },
        { dc:  0, dr:  0, ch: "&", col: [1.00, 0.42, 0.58] },
        { dc:  1, dr:  0, ch: "#", col: [0.98, 0.18, 0.38] },
        { dc:  0, dr:  1, ch: "v", col: [0.22, 0.84, 0.46] },
        { dc: -1, dr:  1, ch: "\\", col: [0.16, 0.72, 0.38] },
        { dc:  1, dr:  1, ch: "/", col: [0.16, 0.72, 0.38] },
        { dc:  0, dr:  2, ch: "|", col: [0.18, 0.82, 0.44] },
        { dc: -1, dr:  2, ch: "<", col: [0.26, 0.90, 0.52] },
        { dc:  1, dr:  3, ch: ">", col: [0.26, 0.90, 0.52] },
        { dc:  0, dr:  3, ch: "|", col: [0.16, 0.74, 0.40] },
        { dc:  0, dr:  4, ch: "|", col: [0.14, 0.66, 0.34] },
      ];

      const baseC = Math.round(cx * COLS);
      const baseR = Math.round(ry * ROWS);
      const pulse = 1 + 0.18 * Math.sin(tSec * 4.2) + (hoverGlow ? 0.32 : 0);

      // Soft pulsing crimson aura around clickable rose while waiting
      if (hoverGlow || this.state === "waiting") {
        const auraR = hoverGlow ? 4.8 : 3.8;
        for (let dr = -4; dr <= 5; dr++) {
          for (let dc = -4; dc <= 4; dc++) {
            const rr = baseR + dr;
            const cc = baseC + dc;
            if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS) continue;
            const d = Math.hypot(dc * 0.9, dr * 1.15);
            if (d < auraR && d > 1.3) {
              const idx = rr * COLS + cc;
              const aw = (1 - d / auraR) * (hoverGlow ? 0.45 : 0.24) * (0.7 + 0.3 * Math.sin(tSec * 3.8));
              this.rBuf[idx] = Math.max(this.rBuf[idx], aw * 1.0);
              this.gBuf[idx] = Math.max(this.gBuf[idx], aw * 0.18);
              this.bBuf[idx] = Math.max(this.bBuf[idx], aw * 0.35);
            }
          }
        }
        // Subtle crisp corner brackets pulsing around the rose so user instantly knows it's clickable!
        const bWave = Math.sin(tSec * 3.6);
        if (hoverGlow || bWave > -0.2) {
          const bc = hoverGlow ? [1.0, 0.88, 0.36] : [1.0, 0.48, 0.62];
          const bOffC = hoverGlow ? 3 : 3;
          const bOffR = hoverGlow ? -2 : -2;
          const corners = [
            [baseR + bOffR, baseC - bOffC, "["],
            [baseR + bOffR, baseC + bOffC, "]"],
          ];
          for (const [rr, cc, ch] of corners) {
            if (rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS) {
              const idx = rr * COLS + cc;
              const k = hoverGlow ? 1.0 : (0.55 + 0.35 * bWave);
              this.charBuf[idx] = ch;
              this.rBuf[idx] = bc[0] * k;
              this.gBuf[idx] = bc[1] * k;
              this.bBuf[idx] = bc[2] * k;
              this.lum[idx] = Math.max(this.lum[idx], 0.8);
            }
          }
        }
      }

      for (const p of pattern) {
        if (scale < 0.4 && Math.abs(p.dr) > 2) continue;
        const rr = baseR + Math.round(p.dr * scale);
        const cc = baseC + Math.round(p.dc * scale);
        if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS) continue;
        const idx = rr * COLS + cc;
        this.charBuf[idx] = p.ch;
        this.rBuf[idx] = clamp(p.col[0] * pulse * alpha, 0, 1);
        this.gBuf[idx] = clamp(p.col[1] * pulse * alpha, 0, 1);
        this.bBuf[idx] = clamp(p.col[2] * pulse * alpha, 0, 1);
        this.lum[idx] = Math.max(this.lum[idx], 0.95 * alpha);
      }
    }

    _spawnSparkBurst(cx, cy, count, palette) {
      const chars = ["*", "+", ".", "'", "@", "~", "^"];
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const spd = 0.04 + Math.random() * 0.16;
        const col = palette[Math.floor(Math.random() * palette.length)];
        this.sparkParticles.push({
          x: cx, y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 0.02,
          ch: chars[Math.floor(Math.random() * chars.length)],
          col,
          life: 0.65 + Math.random() * 0.75,
          age: 0,
        });
      }
    }

    // -----------------------------------------------------------------------
    // Update & Render Loop
    // -----------------------------------------------------------------------
    step(dt) {
      if (this.paused) return;
      this.worldTime += dt;

      // Advance state machine
      if (this.state === "intro") {
        if (this.worldTime >= T_OFFER_START) {
          this.state = "offer_rose";
          this._updateUI();
        }
      } else if (this.state === "offer_rose") {
        if (this.worldTime >= T_OFFER_START + T_OFFER_DUR) {
          this.state = "waiting";
          this._updateUI();
        }
      } else if (this.state === "waiting") {
        // Hold gracefully until user clicks the glowing rose!
      } else {
        this.stateTime += dt;
        if (this.state === "take_rose" && this.stateTime >= T_TAKE_DUR) {
          this.state = "smell_rose";
          this._updateUI();
        } else if (this.state === "smell_rose") {
          this._smellSparkles(dt);
          if (this.stateTime >= T_SMELL_END) {
            this.state = "butterfly";
            this.goneAt.fill(-1);
            if (typeof this.onButterfly === "function") this.onButterfly();
            this._updateUI();
          }
        } else if (this.state === "butterfly" && this._wipe().end) {
          this.state = "done";
          this._updateUI();
          if (typeof this.onTransitionReady === "function") this.onTransitionReady();
        }
      }

      // Update sparkle particles
      for (let i = this.sparkParticles.length - 1; i >= 0; i--) {
        const p = this.sparkParticles[i];
        p.age += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += (p.g === undefined ? 0.06 : p.g) * dt;
        if (p.age >= p.life) this.sparkParticles.splice(i, 1);
      }

      // Occasional delicate ambient rose sparkles while waiting
      if (this.state === "waiting" && Math.random() < dt * 4.5) {
        this.sparkParticles.push({
          x: this.rosePos.x + (Math.random() - 0.5) * 0.05,
          y: this.rosePos.y + (Math.random() - 0.5) * 0.04,
          vx: (Math.random() - 0.5) * 0.018,
          vy: -0.025 - Math.random() * 0.028,
          ch: Math.random() < 0.5 ? "*" : "+",
          col: Math.random() < 0.6 ? [1.0, 0.35, 0.55] : [1.0, 0.85, 0.35],
          life: 0.75,
          age: 0,
        });
      }
    }

    render() {
      const t = this.worldTime;
      const st = this.stateTime;

      // Clear char & color buffers
      this.charBuf.fill(null);
      this.rBuf.fill(0);
      this.gBuf.fill(0);
      this.bBuf.fill(0);
      this.lum.fill(0);

      // 1) Rotating muted 3D Earth
      this._sampleEarth(t);

      // 2) Occasional rare golden-yellow ribbons on intact Earth
      const ribFlash = this._applyYellowRibbons(t);

      // 3) Subtle dark separation halo behind both figures
      for (let idx = 0; idx < ROWS * COLS; idx++) {
        const s = this.sepHalo[idx];
        if (s > 0.01) {
          this.rBuf[idx] *= 1 - s;
          this.gBuf[idx] *= 1 - s;
          this.bBuf[idx] *= 1 - s;
          this.lum[idx] *= 1 - s;
        }
      }

      // 4) Moon plateau horizon floor
      for (let idx = 0; idx < ROWS * COLS; idx++) {
        if (!this.floorMask[idx]) continue;
        const sh = 1 + 0.06 * Math.sin(this.pxX[idx] * 26 - t * 1.1);
        const fl = this.floorLum[idx] * this.floorShadow[idx] * sh;
        if (fl > 0.03) {
          const rf = ribFlash * 0.45;
          this.rBuf[idx] = (0.88 + 0.14 * rf) * fl;
          this.gBuf[idx] = (0.90 + 0.09 * rf) * fl;
          this.bBuf[idx] = (0.95 - 0.05 * rf) * fl;
          this.lum[idx] = Math.min(1, fl);
        }
      }

      // 5) Two seated figures (BOTH 100% solid, richly shaded v3 style!)
      const breath = 1 + 0.04 * Math.sin(t * 1.35);
      const ribBounce = ribFlash * 0.32;
      const smell = this._smellAmount();
      const lean = smell * 2.4;

      for (let idx = 0; idx < ROWS * COLS; idx++) {
        const dm = this.davidMask[idx];
        if (dm > 0.05) {
          const de = this.davidEdge[idx];
          const rim = this.davidRim[idx];
          const vol = this.davidVol[idx];
          const topC = this.davidTop[idx];
          const acc = this.davidAccent[idx];

          let r = 0.62 + 0.38 * clamp(de * 0.75 + rim * 0.65, 0, 1) + 0.08 * acc * (1 - de);
          let g = 0.56 + 0.24 * de + 0.20 * rim + 0.10 * topC * (1 - vol * 0.4);
          let b = 0.12 + 0.46 * (topC * rim) + 0.30 * (1 - de) * (0.4 + 0.6 * acc) + 0.14 * this.davidSpine[idx];

          const om = (1 - rim) * acc * 0.32;
          r = lerp(r, 0.96, om);
          g = lerp(g, 0.56, om);
          b = lerp(b, 0.14, om);

          if (this.davidHead[idx] > 0.5) {
            r = lerp(r, 0.52 + 0.42 * rim, 0.48);
            g = lerp(g, 0.48 + 0.40 * rim, 0.48);
            b = lerp(b, 0.42 + 0.32 * rim, 0.48);
          }

          const dl = clamp(this.davidLum[idx] * breath * 1.12 + 0.16 * ribBounce * rim, 0.20, 1.15);
          this.rBuf[idx] = lerp(this.rBuf[idx], clamp(r, 0, 1) * dl * 1.24, dm);
          this.gBuf[idx] = lerp(this.gBuf[idx], clamp(g, 0, 1) * dl * 1.24, dm);
          this.bBuf[idx] = lerp(this.bBuf[idx], clamp(b, 0, 1) * dl * 1.24, dm);
          this.lum[idx] = lerp(this.lum[idx], clamp(dl, 0, 1), dm);
          this.charBuf[idx] = null;
        }

        const li = lean > 0 ? this._leanIdx(idx, lean) : idx;
        const lm = this.lucyMask[li];
        if (lm > 0.05) {
          const bt = this.lucyBlue[li];
          const rim = this.lucyRim[li];
          const topC = this.lucyTop[li];

          let r = clamp(0.92 - 0.68 * bt + 0.18 * rim * (1 - bt) + 0.14 * ribBounce, 0.12, 1);
          let g = clamp(0.96 - 0.24 * bt + 0.12 * topC + 0.12 * ribBounce, 0.45, 1);
          let b = 1.00;

          if (this.lucyHead[li] > 0.5) {
            r = lerp(r, 0.46 + 0.45 * rim, 0.34);
            g = lerp(g, 0.66 + 0.34 * rim, 0.34);
            b = lerp(b, 0.96 + 0.04 * rim, 0.34);
          }

          const ll = clamp(this.lucyLum[li] * breath * 1.24 + 0.14 * ribBounce * rim, 0.30, 1.18);
          this.rBuf[idx] = lerp(this.rBuf[idx], clamp(r, 0, 1) * ll * 1.24, lm);
          this.gBuf[idx] = lerp(this.gBuf[idx], clamp(g, 0, 1) * ll * 1.24, lm);
          this.bBuf[idx] = lerp(this.bBuf[idx], clamp(b, 0, 1) * ll * 1.24, lm);
          this.lum[idx] = lerp(this.lum[idx], clamp(ll, 0, 1), lm);
          this.charBuf[idx] = null;
        }
      }

      // 6) Quantize base luminance -> crisp ASCII ramp + directional silhouette chars
      const nRamp = ASCII_RAMP.length;
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const idx = r * COLS + c;
          if (this.charBuf[idx] !== null) continue;
          const lv = this.lum[idx];
          if (lv < 0.045) {
            this.charBuf[idx] = " ";
            continue;
          }
          // Horizon crisp line
          if (Math.abs(this.pxY[idx] - HORIZON_Y) < 0.009 && this.davidMask[idx] < 0.3 && this.lucyMask[idx] < 0.3) {
            this.charBuf[idx] = "-";
            continue;
          }
          // Simple Sobel-like gradient for silhouettes
          if (this.isSilhouette[idx] && r > 0 && r < ROWS - 1 && c > 0 && c < COLS - 1) {
            const gx = this.lum[idx + 1] - this.lum[idx - 1];
            const gy = this.lum[idx + COLS] - this.lum[idx - COLS];
            const gmag = Math.hypot(gx, gy);
            if (gmag > 0.22) {
              let ang = ((Math.atan2(gy, gx) * 180) / Math.PI) % 180;
              if (ang < 0) ang += 180;
              if (ang < 22.5 || ang >= 157.5) this.charBuf[idx] = "|";
              else if (ang >= 67.5 && ang < 112.5) this.charBuf[idx] = "-";
              else if (ang >= 112.5) this.charBuf[idx] = "/";
              else this.charBuf[idx] = "\\";
              continue;
            }
          }
          const dl = clamp(lv + (this.bayer[idx] - 0.5) * 0.10, 0, 1);
          const pos = Math.min(nRamp - 1, Math.floor(dl * (nRamp - 1)));
          this.charBuf[idx] = ASCII_RAMP[pos];
        }
      }

      // 7) Twinkling drifting ASCII stars in the dark sky
      for (const s of this.stars) {
        const tw = 0.5 + 0.5 * Math.sin(t * s.speed + s.phase);
        if (tw < 0.20) continue;
        const rr = ((s.r + Math.floor(t * s.driftY)) % ROWS + ROWS) % ROWS;
        const idx = rr * COLS + s.c;
        if (this.lum[idx] < 0.055) {
          const b = s.base * (0.35 + 0.65 * tw);
          this.charBuf[idx] = s.ch;
          if (s.tint === "b") { this.rBuf[idx] = b * 0.72; this.gBuf[idx] = b * 0.85; this.bBuf[idx] = b; }
          else if (s.tint === "y") { this.rBuf[idx] = b; this.gBuf[idx] = b * 0.90; this.bBuf[idx] = b * 0.70; }
          else { this.rBuf[idx] = b; this.gBuf[idx] = b; this.bBuf[idx] = b; }
        }
      }

      // 9) Articulated Arms + Glowing Interactive ASCII Rose!
      const dShoulder = { x: D_CX + 0.044, y: 0.708 };
      const lShoulder = { x: L_CX - 0.040, y: 0.715 };

      if (this.state === "offer_rose") {
        const p = easeInOutCubic((t - T_OFFER_START) / T_OFFER_DUR);
        const rx = lerp(D_CX + 0.045, 0.498, p);
        const ry = lerp(0.716, 0.672, p);
        this.rosePos = { x: rx, y: ry };
        this._drawAsciiSegment(dShoulder.x, dShoulder.y, rx, ry + 0.036, "/", [1.0, 0.80, 0.22], 1);
        this._drawAsciiRose(rx, ry, lerp(0.55, 1.0, p), t, false, p);
      } else if (this.state === "waiting") {
        this.rosePos = { x: 0.498, y: 0.672 };
        this._drawAsciiSegment(dShoulder.x, dShoulder.y, 0.498, 0.708, "/", [1.0, 0.80, 0.22], 1);
        this._drawAsciiRose(0.498, 0.672, 1.0, t, this.roseHover, 1.0);
      } else if (this.state === "take_rose") {
        const p = clamp(st / T_TAKE_DUR, 0, 1);
        if (p < 0.52) {
          // Lucy reaches smoothly out to meet David's rose
          const lp = easeInOutCubic(p / 0.52);
          this.rosePos = { x: 0.498, y: 0.672 };
          this._drawAsciiSegment(dShoulder.x, dShoulder.y, 0.498, 0.708, "/", [1.0, 0.80, 0.22], 1);
          this._drawAsciiSegment(lShoulder.x, lShoulder.y, lerp(lShoulder.x, 0.502, lp), lerp(lShoulder.y, 0.708, lp), "\\", [0.45, 0.82, 1.0], 1);
          this._drawAsciiRose(0.498, 0.672, 1.0, t, false, 1.0);
        } else {
          // David relaxes arm back; Lucy brings the rose gently to her side!
          const rp = easeInOutCubic((p - 0.52) / 0.48);
          const rx = lerp(0.498, L_CX - 0.044, rp);
          const ry = lerp(0.672, 0.684, rp);
          this.rosePos = { x: rx, y: ry };
          this._drawAsciiSegment(dShoulder.x, dShoulder.y, lerp(0.498, dShoulder.x + 0.008, rp), lerp(0.708, 0.722, rp), "/", [1.0, 0.80, 0.22], 1);
          this._drawAsciiSegment(lShoulder.x, lShoulder.y, rx, ry + 0.034, "\\", [0.45, 0.82, 1.0], 1);
          this._drawAsciiRose(rx, ry, 1.0, t, false, 1.0);
        }
      } else if (this.state === "smell_rose" || this.state === "butterfly") {
        // Lucy gülü yüzüne götürür, koklar, sonra yanına indirir
        const rx = lerp(L_CX - 0.044, L_CX - 0.066, smell);
        const ry = lerp(0.684, 0.648, smell) - 0.004 * smell * Math.sin((st - T_TAKE_DUR) * 4.2);
        this.rosePos = { x: rx, y: ry };
        if (smell > 0.02) this._drawAsciiSegment(lShoulder.x, lShoulder.y, rx + 0.004, ry + 0.036, "\\", [0.45, 0.82, 1.0], 1);
        this._drawAsciiRose(rx, ry, 0.96, t, false, 1.0);
      }

      // 10) Floating crimson/gold sparkle particles
      for (const p of this.sparkParticles) {
        const a = 1 - p.age / p.life;
        const cc = Math.floor(p.x * COLS);
        const rr = Math.floor(p.y * ROWS);
        if (rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS) {
          const idx = rr * COLS + cc;
          this.charBuf[idx] = p.ch;
          this.rBuf[idx] = Math.max(this.rBuf[idx], p.col[0] * a);
          this.gBuf[idx] = Math.max(this.gBuf[idx], p.col[1] * a);
          this.bBuf[idx] = Math.max(this.bBuf[idx], p.col[2] * a);
        }
      }

      // 10.5) Mavi kelebek geçtiği yeri ışık tozuna çevirip siler
      if (this.state === "butterfly") this._eraseCells(t);

      // 11) Draw crisp ASCII text grid to offscreen sceneCanvas
      const sctx = this.sctx;
      sctx.fillStyle = "#000";
      sctx.fillRect(0, 0, W, H);
      sctx.font = 'bold 14px Consolas, "Courier New", monospace';
      sctx.textAlign = "center";
      sctx.textBaseline = "middle";

      for (let r = 0; r < ROWS; r++) {
        const py = r * CELL_H + CELL_H * 0.54;
        for (let c = 0; c < COLS; c++) {
          const idx = r * COLS + c;
          const ch = this.charBuf[idx];
          if (!ch || ch === " ") continue;
          const rr = Math.min(255, Math.max(0, Math.round(this.rBuf[idx] * 255)));
          const gg = Math.min(255, Math.max(0, Math.round(this.gBuf[idx] * 255)));
          const bb = Math.min(255, Math.max(0, Math.round(this.bBuf[idx] * 255)));
          if (rr < 6 && gg < 6 && bb < 6) continue;
          sctx.fillStyle = `rgb(${rr},${gg},${bb})`;
          sctx.fillText(ch, c * CELL_W + CELL_W * 0.5, py);
        }
      }

      // 12) Selective OLED bloom pass + slow cinematic zoom + shake!
      const bctx = this.bctx;
      bctx.clearRect(0, 0, 270, 270);
      bctx.drawImage(this.sceneCanvas, 0, 0, 270, 270);

      const ctx = this.ctx;
      ctx.save();
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, W, H);

      const cam = this._cam();
      ctx.translate(W * 0.5, H * 0.52);
      ctx.scale(cam.z, cam.z);
      ctx.translate(-W * cam.x, -H * cam.y);

      ctx.drawImage(this.sceneCanvas, 0, 0);
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.36;
      ctx.filter = "blur(4px)";
      ctx.drawImage(this.bloomCanvas, 0, 0, W, H);
      ctx.filter = "none";
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      ctx.restore();

      // 13) Subtle interactive prompt right underneath the canvas scene when waiting
      if (this.state === "waiting") {
        const pulse = 0.78 + 0.22 * Math.sin(t * 3.8);
        ctx.save();
        // Küçük ekranda yazı okunur kalsın: ekranda ~14 px
        const px = clamp((14 * W) / (this.canvas.clientWidth || W), 17, 46);
        ctx.font = `bold ${px.toFixed(0)}px Consolas, "Courier New", monospace`;
        ctx.textAlign = "center";
        ctx.fillStyle = this.roseHover
          ? `rgba(255, 224, 92, 0.98)`
          : `rgba(255, 128, 158, ${pulse.toFixed(2)})`;
        ctx.fillText(
          this.roseHover ? "✦ [ GÜLÜ AL ] ✦" : TOUCH ? "✦ gülü almak için ona dokun" : "✦ gülü almak için üzerine tıkla",
          W * 0.50,
          H * 0.958
        );
        ctx.restore();
      }

      // 14) Sahne bitti: zemin tamamen karanlık, sahne 2 üstte devam ediyor
      if (this.state === "done") {
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, W, H);
      }
    }

    // Yavaş yakınlaşma; gül koklanırken kamera çifte sokulur, kelebek gelince geri çekilir
    _cam() {
      const near = this.state === "smell_rose" || this.state === "butterfly"
        ? smoothstep((this.stateTime - T_TAKE_DUR) / 1.1) * (1 - smoothstep((this.stateTime - T_SMELL_END + 0.5) / 1.3)) : 0;
      const z = 1.0 + 0.04 * smoothstep(Math.min(this.worldTime, 12) / 12);
      return { z: lerp(z, 2.0, near), x: lerp(0.5, 0.545, near), y: lerp(0.52, 0.665, near) };
    }

    // 0 → 1 → 0: gül yüze yaklaşır, koklanır, geri iner
    _smellAmount() {
      if (this.state !== "smell_rose" && this.state !== "butterfly") return 0;
      const st = this.stateTime;
      return smoothstep((st - T_TAKE_DUR - 0.1) / 0.9) * (1 - smoothstep((st - T_SMELL_END + 0.3) / 0.9));
    }

    // Başın eğilmesi: omuzdan yukarı doğru artan yatay kayma
    _leanIdx(idx, lean) {
      const k = smoothstep((0.712 - this.pxY[idx]) / 0.04);
      const src = idx + Math.round(lean * k);
      return Math.floor(src / COLS) === Math.floor(idx / COLS) ? src : idx;
    }

    _smellSparkles(dt) {
      const s = this.stateTime - T_TAKE_DUR, face = { x: L_CX - 0.03, y: 0.638 };
      if (s > 0.8 && s < 2.4 && Math.random() < dt * 26) {
        // Koku: gülden yüze süzülen minik ışıklar
        const life = 0.5 + Math.random() * 0.35;
        const x = this.rosePos.x + (Math.random() - 0.5) * 0.045, y = this.rosePos.y - 0.012 - Math.random() * 0.03;
        this.sparkParticles.push({
          x, y, vx: (face.x - x) / life, vy: (face.y - y) / life - 0.02, g: 0.04,
          ch: "*+.~"[Math.floor(Math.random() * 4)],
          col: Math.random() < 0.7 ? [1.0, 0.45, 0.66] : [1.0, 0.86, 0.62], life, age: 0,
        });
      }
      if (s > 1.7 && s < 3.0 && Math.random() < dt * 3.2) {
        this.sparkParticles.push({
          x: L_CX - 0.02 + (Math.random() - 0.5) * 0.05, y: 0.598, vx: (Math.random() - 0.5) * 0.03, vy: -0.055, g: -0.01,
          ch: "\u2665", col: [1.0, 0.36, 0.56], life: 1.7, age: 0,
        });
      }
    }

    // Kelebeğin ekrandaki yeri ve silme yarıçapı (scenes.js verir; yoksa ortadan açılan daire)
    _wipe() {
      const b = typeof this.butterflyAt === "function" ? this.butterflyAt() : null;
      if (b) return b;
      const k = (this.stateTime - T_SMELL_END) / 2.6;
      return { x: 0.5, y: 0.6, r: k * 1.3, rest: 0, end: k > 1.25 };
    }

    _eraseCells(t) {
      const b = this._wipe(), cam = this._cam();
      const bx = (b.x - 0.5) / cam.z + cam.x, by = (b.y - 0.52) / cam.z + cam.y;
      for (let idx = 0; idx < ROWS * COLS; idx++) {
        const rnd = this.cellRnd[idx];
        if (this.goneAt[idx] < 0) {
          const d = Math.hypot(this.pxX[idx] - bx, this.pxY[idx] - by);
          if (d < b.r * (0.55 + 0.55 * rnd) || rnd < b.rest) this.goneAt[idx] = t;
          else continue;
        }
        const age = (t - this.goneAt[idx]) / (0.45 + 0.6 * rnd);
        const had = this.charBuf[idx] && this.charBuf[idx] !== " ";
        if (age >= 1 || (!had && rnd > 0.16)) { this.charBuf[idx] = null; continue; }
        // Önce parlak mavi-beyaz, sonra küçülerek söner
        const k = 1 - age, hot = clamp(k * 1.6 - 0.35, 0, 1);
        this.charBuf[idx] = age < 0.3 ? "*" : age < 0.6 ? "+" : ".";
        this.rBuf[idx] = lerp(0.20, 0.86, hot) * k;
        this.gBuf[idx] = lerp(0.50, 0.95, hot) * k;
        this.bBuf[idx] = k;
      }
    }

    // -----------------------------------------------------------------------
    // Events & Controls
    // -----------------------------------------------------------------------
    _canvasCoords(ev) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: (ev.clientX - rect.left) / rect.width,
        y: (ev.clientY - rect.top) / rect.height,
      };
    }

    _isOverRose(pt) {
      if (this.state !== "waiting") return false;
      const dx = pt.x - this.rosePos.x;
      const dy = pt.y - (this.rosePos.y + 0.012);
      // Parmak için en az ~38 px yarıçap
      return Math.hypot(dx, dy) < Math.max(0.068, Math.min(0.12, 38 / (this.canvas.clientWidth || W)));
    }

    _bindEvents() {
      // Ekran kilitlenince / başka uygulamaya geçince müzik arkada çalmasın
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) this.tracks.forEach((a) => a && a.pause());
        else this._play();
      });
      this.canvas.addEventListener("mousemove", (ev) => {
        const over = this._isOverRose(this._canvasCoords(ev));
        this.roseHover = over;
        this.canvas.style.cursor = over ? "pointer" : "default";
      });
      this.canvas.addEventListener("mouseleave", () => {
        this.roseHover = false;
        this.canvas.style.cursor = "default";
      });
      this.canvas.addEventListener("click", (ev) => {
        this._ensureAudio();
        if (this._isOverRose(this._canvasCoords(ev))) {
          this.clickRose();
        }
      });
    }

    // 0: açılış müziği, 1: ikinci sahneden sonraki şarkı
    get audio() { return this.tracks[this.track]; }

    _hasTrack(i) {
      const a = this.tracks[i];
      return !!a && !a.error && a.networkState !== 3; // 3: dosya bulunamadı
    }

    _play() {
      const a = this.audio, i = this.track;
      if (!a || this.hushed || this.muted || this.paused || !a.paused) return;
      a.play().catch((e) => {
        if (i === 1 && this.track === 1 && e.name === "NotSupportedError") this.playTrack(0);
      });
    }

    _ensureAudio() {
      this._play();
      // Telefonlar şarkıyı ancak bir dokunuşla açtırır: ikinci parçanın iznini şimdiden al
      const b = this.tracks[1];
      if (this.primed || this.track !== 0 || !this._hasTrack(1)) return;
      this.primed = true;
      b.muted = true;
      b.play().then(() => {
        if (this.track !== 1) { b.pause(); b.currentTime = 0; }
        b.muted = this.muted;
      }).catch(() => { this.primed = false; b.muted = this.muted; });
    }

    // Çalan müziği yumuşakça kıs ve sustur; sessizlik playTrack ile biter
    hush() { this.hushed = true; }

    playTrack(i) {
      if (i === this.track && !this.hushed) return;
      this.hushed = false;
      if (i === this.track || !this._hasTrack(i)) { this._play(); return; } // dosya yoksa eldeki müzik sürer
      const old = this.audio;
      this.track = i;
      this.audio.currentTime = 0;
      this.audio.muted = this.muted;
      // iPhone ses düzeyini koddan değiştirtmez; orada yumuşak geçiş yerine doğrudan geç
      this.audio.volume = 0.01;
      this.canFade = this.audio.volume < 0.5;
      if (!this.canFade && old) old.pause();
      this._play();
    }

    _mixAudio(dt) {
      this.tracks.forEach((a, i) => {
        if (!a) return;
        const on = i === this.track && !this.hushed, max = Number(a.dataset.volume) || 1;
        if (on ? a.volume < max : !a.paused && this.gain[i] > 0) {
          this.gain[i] = clamp(this.gain[i] + (on ? dt : -dt) / 1.6, 0, 1);
          a.volume = Math.max(0.01, this.gain[i] * max);
        }
        if (!on && !a.paused && this.gain[i] <= 0 && !(i === 1 && a.muted)) a.pause();
      });
    }

    clickRose() {
      if (this.state !== "waiting") return;
      this._ensureAudio();
      this.state = "take_rose";
      this.stateTime = 0;
      this.roseHover = false;
      this.canvas.style.cursor = "default";
      this._spawnSparkBurst(this.rosePos.x, this.rosePos.y, 26, [
        [1.0, 0.25, 0.45],
        [1.0, 0.52, 0.68],
        [1.0, 0.88, 0.30],
      ]);
      this._updateUI();
    }

    reset() {
      if (typeof this.onReset === "function") this.onReset();
      this.state = "intro";
      this.paused = false;
      this.worldTime = 0;
      this.stateTime = 0;
      this.sparkParticles = [];
      this.roseHover = false;
      this.canvas.style.cursor = "default";
      if (this.tracks[1]) this.tracks[1].pause();
      this.track = 0; this.gain = [1, 0]; this.hushed = false;
      if (this.audio) { this.audio.volume = 1; this.audio.currentTime = 0; this._play(); }
      this._updateUI();
    }

    togglePause() {
      this.paused = !this.paused;
      if (this.paused) this.tracks.forEach((a) => a && a.pause());
      else this._play();
      this._updateUI();
    }

    toggleMute() {
      this.muted = !this.muted;
      this.tracks.forEach((a) => a && (a.muted = this.muted));
      this._play();
      this._updateUI();
    }

    jumpTo(phase) {
      this.sparkParticles = [];
      if (phase === "intro") { this.state = "intro"; this.worldTime = 0; this.stateTime = 0; }
      else if (phase === "ribbon") { this.state = "intro"; this.worldTime = 4.0; this.stateTime = 0; }
      else if (phase === "waiting") { this.state = "waiting"; this.worldTime = 8.2; this.stateTime = 0; }
      else if (phase === "take_rose") { this.state = "take_rose"; this.worldTime = 9.0; this.stateTime = 0.4; }
      else if (phase === "smell") { this.state = "smell_rose"; this.worldTime = 10.6; this.stateTime = T_TAKE_DUR; }
      else if (phase === "transition") { this.state = "done"; this.worldTime = 19.0; this.stateTime = T_SMELL_END; }
      this._updateUI();
    }

    _updateUI() {
      const labels = {
        intro: "İzliyor (Dünya dönüyor)",
        offer_rose: "Gül uzatılıyor...",
        waiting: TOUCH ? "Güle dokun!" : "Güle tıkla!",
        take_rose: "Gül alınıyor...",
        smell_rose: "Gülü kokluyor...",
        butterfly: "Mavi bir kelebek geliyor...",
        done: "Kelebek buketi örüyor...",
      };
      if (this.ui.phaseEl) {
        this.ui.phaseEl.textContent = this.externalLabel || labels[this.state] || this.state;
        this.ui.phaseEl.dataset.state = this.state;
      }
      if (this.ui.pauseBtn) this.ui.pauseBtn.textContent = this.paused ? "▶ Devam" : "⏸ Duraklat";
      if (this.ui.muteBtn) this.ui.muteBtn.textContent = this.muted ? "🔇 Ses Aç" : "🔊 Sesi Kapat";
    }

    start() {
      const loop = (ts) => {
        if (this.lastFrameTs === null) this.lastFrameTs = ts;
        const dt = Math.min(0.05, (ts - this.lastFrameTs) / 1000);
        this.lastFrameTs = ts;
        this._mixAudio(dt);
        // scenes.js covers the stage completely once it has faded in
        if (!this.suspended) {
          this.step(dt);
          // Telefonda ızgarayı ~30 fps çiz: ısınma ve pil için; hareketin hızı değişmez
          if (!TOUCH || !(ts - this.lastDraw < 28)) { this.lastDraw = ts; this.render(); }
        }
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }
  }

  // Boot
  window.addEventListener("DOMContentLoaded", () => {
    const canvas = document.getElementById("stage");
    const ui = {
      phaseEl: document.getElementById("phaseBadge"),
      pauseBtn: document.getElementById("pauseBtn"),
      muteBtn: document.getElementById("muteBtn"),
      replayBtn: document.getElementById("replayBtn"),
      audio: document.getElementById("bgAudio"),
      audio2: document.getElementById("bgAudio2"),
    };
    const app = new AsciiMoonApp(canvas, ui);
    window.sceneApp = app;
    ui.pauseBtn.addEventListener("click", () => app.togglePause());
    ui.muteBtn.addEventListener("click", () => app.toggleMute());
    ui.replayBtn.addEventListener("click", () => app.reset());
    app.start();
  });
})();
