/*
 * Devam sahneleri (WebGL2, kütüphanesiz):
 *   1) buket  : mavi kelebek ilk sahneyi ışığa çevirir, tozdan gül + zambak buketi örer
 *   2) kalp   : onlarca dilde "seni seviyorum"dan oluşan 3B kalp
 *   3) zambak : dumanların içinde açan zambaklar; dokununca yaklaşıp ışığa dağılır
 *   4) mektup : zarf açılır, mesaj yazılır; dokununca arkasından havai fişek çıkar
 *   5) isimler: kelimeler POLAT ♥ GÖKSU yazar (final)
 *
 * interactive.js'te gül koklandıktan sonra (onButterfly) otomatik başlar.
 * Tek bir sahneyi denemek için: index.html#buket  #kalp  #zambak  #mektup  #isimler
 */
(() => {
  "use strict";

  // =========================================================================
  // KİŞİSELLEŞTİRME — yazıları buradan değiştirebilirsin
  // =========================================================================
  const METIN = {
    // MEKTUP: iki ters tırnak (`) arasına yaz. Her satır mektupta da ayrı satır olur,
    // boş satır boşluk bırakır. Uzun yazılırsa harfler sığacak kadar küçülür;
    // telefonda rahat okunması için 10-12 kısa satırı geçmemesi iyi olur.
    mektup: `
      Hayatım,

      Bazı sözler zamanla silinir,
      bazı çiçekler solar...
      ama sana duyduğum sevgi
      her gün yeniden açar.

      İyi ki varsın.
    `,

    ipucuBuket: "✦ devam etmek için bukete dokun",
    ipucuKalp: "✦ kalbe dokun",
    ipucuZambak: "✦ bu çiçekler hiç solmayacak — birine dokun ✦",
    ipucuMektup: "✦ okuduysan mektuba dokun ✦",
    sonMesaj: "", // finalde altta yazı istersen buraya yaz

    // Finalde kelimelerle yazılan isimler (üst, alt)
    isimler: ["POLAT", "GÖKSU"],

    // Buketin dokusunu oluşturan minik yazılar (isim de yazılabilir)
    doku: {
      kagit: "seni_seviyorum.",
      gul: "gül{}aşk;",
      krem: "gül{}canım;",
      zambak: "zambak{}",
      yaprak: "yaprak()",
      kurdele: "kurdele~",
      kelebek: "kelebek*",
    },

    // Kalbi oluşturan sözler. İlk satırdakiler daha sık görünür.
    sikSozler: ["Seni seviyorum", "Seni çok seviyorum"],
    sozler: [
      "I love you", "Je t'aime", "Ich liebe dich", "Te amo", "Ti amo", "Eu te amo",
      "Я тебя люблю", "Я тебе кохаю", "Kocham cię", "Szeretlek", "Te iubesc", "Miluji tě",
      "Jag älskar dig", "Jeg elsker deg", "Ég elska þig", "Rakastan sinua", "Ik hou van jou",
      "Volim te", "Обичам те", "Σ' αγαπώ", "Səni sevirəm", "Ez ji te hez dikim", "أحبك",
      "دوستت دارم", "אני אוהב אותך", "मैं तुमसे प्यार करता हूँ", "愛してる", "사랑해요", "我爱你",
      "Anh yêu em", "Nakupenda", "Aku cinta kamu", "Mahal kita", "ฉันรักเธอ", "Is breá liom thú",
    ],
  };

  // =========================================================================
  // Sabitler ve yardımcılar
  // =========================================================================
  const SIZE = 1200;               // çizim çözünürlüğü (kare)
  const GX = 240, GY = 150;        // karakter ızgarası (hücre 5x8 px)
  const TAU = Math.PI * 2;
  const GOLD = Math.PI * (3 - Math.sqrt(5));
  const rad = (d) => (d * Math.PI) / 180;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const easeOut = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // --- vec3 / mat4 ---
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

  function mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
    return o;
  }
  const persp = (fov, n, f) => {
    const t = 1 / Math.tan(fov / 2);
    return new Float32Array([t, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]);
  };
  const trans = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
  const rotY = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); };
  const rotX = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); };
  const basis = (x, y, z, o, k) => new Float32Array([x[0] * k, x[1] * k, x[2] * k, 0, y[0] * k, y[1] * k, y[2] * k, 0, z[0] * k, z[1] * k, z[2] * k, 0, o[0], o[1], o[2], 1]);

  // Yerel çerçeve: Y ekseni = çiçeğin baktığı yön
  function frame(axis, spin) {
    const y = norm(axis);
    const ref = Math.abs(y[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0];
    const x0 = norm(cross(ref, y)), z0 = cross(x0, y);
    const c = Math.cos(spin), s = Math.sin(spin);
    const x = [0, 1, 2].map((i) => x0[i] * c + z0[i] * s);
    return { x, y, z: cross(x, y) };
  }
  const place = (O, F, l) => [
    O[0] + F.x[0] * l[0] + F.y[0] * l[1] + F.z[0] * l[2],
    O[1] + F.x[1] * l[0] + F.y[1] * l[1] + F.z[1] * l[2],
    O[2] + F.x[2] * l[0] + F.y[2] * l[1] + F.z[2] * l[2],
  ];

  // =========================================================================
  // Zambak taç yaprağı — açılma miktarına (bloom 0..1) göre biçim
  // =========================================================================
  const PATH_N = 24;
  function lilyPath(bloom, inner, flare = 1) {
    const rho = [0], y = [0], th = [];
    for (let i = 0; i <= PATH_N; i++) {
      const s = i / PATH_N;
      const open = lerp(13, (inner ? 112 : 124) * flare, Math.pow(s, 0.85));
      const shut = lerp(46, -44, s);
      th.push(rad(lerp(shut, open, bloom)));
      if (i < PATH_N) {
        rho.push(rho[i] + Math.sin(th[i]) / PATH_N);
        y.push(y[i] + Math.cos(th[i]) / PATH_N);
      }
    }
    return { rho, y, th };
  }
  function lilyPoint(path, s, v, phi, inner, bloom, L, seed, wide = 1) {
    const f = clamp(s, 0, 1) * PATH_N, i = Math.min(PATH_N - 1, Math.floor(f)), k = f - i;
    const rho = lerp(path.rho[i], path.rho[i + 1], k);
    const yy = lerp(path.y[i], path.y[i + 1], k);
    const th = lerp(path.th[i], path.th[i + 1], k);
    const w = (inner ? 0.235 : 0.17) * wide * 2.15 * Math.pow(s + 0.06, 0.6) * Math.pow(Math.max(0, 1 - s), wide > 1 ? 0.72 : 0.62);
    const across = v * w * (0.75 + 0.25 * bloom);
    const lift = (0.3 * v * v * w + 0.03 * Math.sin(s * 17 + seed * 5 + v * 2) * Math.pow(Math.abs(v), 3) * s) * bloom;
    const R = rho - lift * Math.cos(th), Y = yy + lift * Math.sin(th);
    const a = clamp(across / Math.max(R, 0.06), -1.25, 1.25);
    const px = lerp(R * Math.cos(a), R, bloom), pz = lerp(R * Math.sin(a), across, bloom);
    const c = Math.cos(phi), d = Math.sin(phi);
    return [(px * c - pz * d) * L, Y * L, (px * d + pz * c) * L];
  }

  // =========================================================================
  // WebGL yardımcıları
  // =========================================================================
  let gl = null;

  function program(vs, fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, "#version 300 es\nprecision highp float;\nprecision highp int;\n" + src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    const loc = {};
    const u = (n) => (n in loc ? loc[n] : (loc[n] = gl.getUniformLocation(p, n)));
    return {
      use() { gl.useProgram(p); return this; },
      f(n, ...v) { gl["uniform" + v.length + "f"](u(n), ...v); return this; },
      fv(n, v) { gl.uniform1fv(u(n), v); return this; },
      m(n, v) { gl.uniformMatrix4fv(u(n), false, v); return this; },
      tex(n, unit, t) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u(n), unit); return this; },
    };
  }

  // layout: [[konum, bileşen], ...]
  function vao(data, layout, index, usage, divisor) {
    const v = gl.createVertexArray(), buf = gl.createBuffer();
    gl.bindVertexArray(v);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, usage || gl.STATIC_DRAW);
    const stride = layout.reduce((s, l) => s + l[1], 0) * 4;
    let off = 0;
    for (const [locn, n] of layout) {
      gl.enableVertexAttribArray(locn);
      gl.vertexAttribPointer(locn, n, gl.FLOAT, false, stride, off);
      if (divisor) gl.vertexAttribDivisor(locn, divisor);
      off += n * 4;
    }
    if (index) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    }
    gl.bindVertexArray(null);
    return { v, buf, n: index ? index.length : data.length / (stride / 4) };
  }

  function texture(w, h, internal, format, type, filter) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function target(w, h, colors, depth) {
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    colors.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
    if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    gl.drawBuffers(colors.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    return { fb, w, h, tex: colors[0], colors, depth };
  }
  const bind = (t) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); gl.viewport(0, 0, t ? t.w : SIZE, t ? t.h : SIZE); };
  const quad = () => { gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3); };

  function canvasTexture(cv, mip) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  }

  const VS_QUAD = `out vec2 vUv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUv=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;
  const HASH = `float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
    float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }`;

  // Dört kollu pırıltılar (kalp ve zambak sahneleri ortak kullanır)
  const starProgram = () => program(`
    layout(location=0) in vec3 aP; layout(location=1) in vec4 aR; // boy, faz, hız, keskinlik
    uniform mat4 uMVP; uniform float uT,uFade; out float vL;
    void main(){ gl_Position=uMVP*vec4(aP,1.);
      float tw=pow(.5+.5*sin(uT*aR.z+aR.y),aR.w);
      vL=tw*uFade; gl_PointSize=vL<.02?0.:aR.x*(.55+.45*tw); }`, `
    in float vL; uniform vec3 uCol; out vec4 o;
    void main(){ vec2 p=abs(gl_PointCoord*2.-1.);
      float core=exp(-dot(p,p)*38.)*1.5;
      float ray=exp(-p.x*21.)*exp(-p.y*2.9)+exp(-p.y*21.)*exp(-p.x*2.9);
      float e=(1.-smoothstep(.6,1.,p.x))*(1.-smoothstep(.6,1.,p.y));
      float a=(core+ray*.8)*e*vL; o=vec4(mix(uCol,vec3(1.),clamp(core,0.,1.))*a,a); }`);

  // =========================================================================
  // SAHNE 1 — BUKET
  // =========================================================================
  const MAT = { paper: 0, rose: 1, cream: 2, lily: 3, fil: 4, anther: 5, stigma: 6, leaf: 7, ribbon: 8, dome: 9, wing: 10, body: 11 };
  const T_BUILD = 4.2;

  class Mesh {
    constructor() { this.v = []; this.i = []; }
    // fn(a,b) -> [x,y,z]; a,b 0..1. o: {mat,t0,seed,org,uv}
    patch(na, nb, fn, o) {
      const base = this.v.length / 14, pts = [];
      for (let a = 0; a <= na; a++) for (let b = 0; b <= nb; b++) pts.push(fn(a / na, b / nb));
      const at = (a, b) => pts[clamp(a, 0, na) * (nb + 1) + clamp(b, 0, nb)];
      for (let a = 0; a <= na; a++) for (let b = 0; b <= nb; b++) {
        const p = at(a, b);
        const n = norm(cross(sub(at(a + 1, b), at(a - 1, b)), sub(at(a, b + 1), at(a, b - 1))));
        const uv = o.uv ? o.uv(a / na, b / nb) : [a / na, b / nb];
        const t0 = typeof o.t0 === "function" ? o.t0(p) : o.t0;
        this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], uv[0], uv[1], o.mat, t0, o.seed || 0, ...(o.org || p));
      }
      for (let a = 0; a < na; a++) for (let b = 0; b < nb; b++) {
        const q = base + a * (nb + 1) + b;
        this.i.push(q, q + 1, q + nb + 1, q + 1, q + nb + 2, q + nb + 1);
      }
    }
    // Merkez çizgisi boyunca boru
    tube(line, r, o) {
      const n = line.length - 1;
      this.patch(n, 6, (a, b) => {
        const i = Math.round(a * n), p = line[i];
        const T = norm(sub(line[Math.min(n, i + 1)], line[Math.max(0, i - 1)]));
        const X = norm(cross(T, Math.abs(T[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), Y = cross(T, X);
        const c = Math.cos(b * TAU) * r, s = Math.sin(b * TAU) * r;
        return [0, 1, 2].map((k) => p[k] + X[k] * c + Y[k] * s);
      }, o);
    }
    ellipsoid(C, F, rx, ry, rz, o) {
      this.patch(7, 9, (a, b) => {
        const t = a * Math.PI, f = b * TAU;
        return place(C, F, [Math.sin(t) * Math.cos(f) * rx, Math.cos(t) * ry, Math.sin(t) * Math.sin(f) * rz]);
      }, o);
    }
    upload() {
      return vao(new Float32Array(this.v), [[0, 3], [1, 3], [2, 2], [3, 3], [4, 3]], new Uint32Array(this.i));
    }
  }

  function addRose(m, O, F, size, mat, t0, seed) {
    const n = 19;
    for (let k = 0; k < n; k++) {
      const q = k / (n - 1);
      const lean = rad(3 + 70 * Math.pow(q, 1.15)), L = size * (0.78 + 0.42 * q), span = lerp(1.6, 0.8, q), r0 = size * (0.02 + 0.17 * q);
      m.patch(9, 10, (s, b) => {
        const u = b * 2 - 1, e = 1 - 0.2 * Math.pow(Math.abs(u), 2.6);
        const curl = q * smooth(0.55, 1, s), a = GOLD * k + seed * 7 + u * span;
        const rho = r0 + L * s * e * Math.sin(lean) + L * curl * 0.16 + size * 0.05 * u * (1 - q);
        const y = L * s * e * Math.cos(lean) - L * curl * 0.17 - size * 0.32 * q;
        return place(O, F, [Math.cos(a) * rho, y, Math.sin(a) * rho]);
      }, { mat, t0, seed: k + seed, org: O, uv: (s) => [s, q] });
    }
  }

  function addLily(m, O, F, L, t0, seed) {
    const paths = [lilyPath(1, false), lilyPath(1, true)];
    for (let k = 0; k < 6; k++) {
      const inner = k % 2, phi = (k / 6) * TAU;
      m.patch(18, 10, (s, b) => place(O, F, lilyPoint(paths[inner], s, b * 2 - 1, phi, inner, 1, L, seed + k)),
        { mat: MAT.lily, t0, seed: seed + k, org: O, uv: (s, b) => [s, b * 2 - 1] });
    }
    for (let k = 0; k < 7; k++) {
      const pistil = k === 6, len = L * (pistil ? 0.86 : 0.7), phi = ((k + 0.5) / 6) * TAU + seed;
      const line = [[0, 0, 0]];
      for (let i = 0; i < 10; i++) {
        const th = rad(pistil ? 4 + i * 2.2 : 7 + i * 4.4), p = line[i];
        line.push([p[0] + Math.sin(th) * Math.cos(phi) * len / 10, p[1] + Math.cos(th) * len / 10, p[2] + Math.sin(th) * Math.sin(phi) * len / 10]);
      }
      const w = line.map((p) => place(O, F, p)), tip = w[10];
      m.tube(w, L * (pistil ? 0.023 : 0.017), { mat: MAT.fil, t0: t0 + 0.15, org: O });
      if (pistil) m.ellipsoid(tip, F, L * 0.05, L * 0.04, L * 0.05, { mat: MAT.stigma, t0: t0 + 0.15, org: O });
      else {
        const side = place([0, 0, 0], F, [-Math.sin(phi), 0.35, Math.cos(phi)]);
        m.ellipsoid(tip, frame(side, 0), L * 0.03, L * 0.092, L * 0.03, { mat: MAT.anther, t0: t0 + 0.15, org: O });
      }
    }
  }

  function addLeaf(m, O, F, len, wid, bend, t0, seed) {
    m.patch(10, 6, (s, b) => {
      const v = b * 2 - 1, w = wid * Math.pow(Math.sin(Math.PI * Math.pow(clamp(s, 0.001, 1), 0.7)), 0.9), th = rad(20 + bend * s);
      return place(O, F, [Math.sin(th) * len * s, Math.cos(th) * len * s * 0.9 + 0.25 * w * v * v, v * w]);
    }, { mat: MAT.leaf, t0, seed, org: O, uv: (s, b) => [s, b * 2 - 1] });
  }

  function buildBouquet() {
    const m = new Mesh(), R = rng(77);
    const dir = (el, az) => [Math.cos(rad(el)) * Math.sin(rad(az)), Math.sin(rad(el)), Math.cos(rad(el)) * Math.cos(rad(az))];
    const bloomAt = (d) => 2.35 + 0.95 * smooth(-0.1, 1, d[1]) + R() * 0.25;

    // Zambaklar
    const lilies = [];
    for (let k = 0; k < 5; k++) lilies.push(dir(9 + (k % 2) * 6, 26 + k * 72));
    for (let k = 0; k < 4; k++) lilies.push(dir(47 + (k % 2) * 7, -12 + k * 90));
    lilies.push(dir(86, 40));
    lilies.forEach((d, k) => addLily(m, d.map((x) => x * 0.76), frame(d, k * 1.9), 0.6, bloomAt(d), k * 1.37));

    // Güller: küre üzerine eşit dağıt, zambaklara çok yakın olanları at
    let nRose = 0;
    const N = 66;
    for (let k = 0; k < N; k++) {
      const y = 1 - (k + 0.5) / N * 1.22, r = Math.sqrt(Math.max(0, 1 - y * y)), a = k * GOLD;
      const d = [Math.cos(a) * r, y, Math.sin(a) * r];
      const near = Math.max(...lilies.map((l) => dot(l, d)));
      if (near > Math.cos(rad(16))) continue;
      if (near < Math.cos(rad(19)) || nRose % 2 === 0) {
        const cream = (nRose * 7) % 10 < 4;
        addRose(m, d.map((x) => x * 0.8), frame(d, k), 0.148 + R() * 0.02, cream ? MAT.cream : MAT.rose, bloomAt(d) - 0.15, k * 0.61);
      } else {
        addLeaf(m, d.map((x) => x * 0.78), frame(d, k * 2.1), 0.36, 0.085, 70, bloomAt(d), k);
      }
      nRose++;
    }
    for (let k = 0; k < 26; k++) {
      const d = dir(-4 + R() * 66, R() * 360);
      addLeaf(m, d.map((x) => x * 0.8), frame(d, R() * TAU), 0.3 + R() * 0.12, 0.07, 60 + R() * 30, bloomAt(d), k + 0.5);
    }
    // Aradaki boşlukları dolduran koyu yeşil kubbe
    m.patch(20, 32, (a, b) => { const t = a * Math.PI * 0.62; return [Math.sin(t) * Math.cos(b * TAU) * 0.8, Math.cos(t) * 0.8, Math.sin(t) * Math.sin(b * TAU) * 0.8]; },
      { mat: MAT.dome, t0: 3.0, org: [0, -0.1, 0] });

    // Ambalaj kağıdı
    const TIE = -1.25, cone = (y) => 0.17 + Math.pow(clamp((y - TIE) / 1.36, 0, 1.25), 0.9) * 1.04;
    const rise = (p) => 1.15 + smooth(-1.7, 0.3, p[1]) * 1.35;
    [[5, 0, 0.0], [5, 0.5, 0.05], [6, 0.2, 0.09]].forEach(([corners, turn, gap], layer) => {
      m.patch(22, 160, (s, b) => {
        const a = b * TAU, tri = Math.abs((((b * corners + turn) % 1) + 1) % 1 * 2 - 1);
        const top = lerp(-0.56 - layer * 0.04, 0.2 - layer * 0.13, Math.pow(tri, 1.5));
        const y = lerp(TIE, top, s);
        const fold = (0.03 * Math.sin(a * corners * 3 + layer) + 0.016 * Math.sin(a * 23 + layer * 2)) * smooth(0, 0.5, s);
        const r = cone(y) + gap * s + fold + 0.05 * smooth(0.8, 1, s) * tri;
        return [Math.sin(a) * r, y, Math.cos(a) * r];
      }, { mat: MAT.paper, t0: rise, seed: layer });
    });
    m.patch(10, 120, (s, b) => {
      const a = b * TAU, ruf = Math.sin(a * 11) * 0.09 + Math.sin(a * 17 + 1) * 0.04;
      const r = 0.17 + 0.29 * Math.pow(s, 0.75) * (1 + ruf * s);
      return [Math.sin(a) * r, TIE - 0.42 * s + 0.03 * s * Math.sin(a * 11 + 1), Math.cos(a) * r];
    }, { mat: MAT.paper, t0: rise, seed: 5 });

    // Kurdele
    const rb = { mat: MAT.ribbon, t0: 1.55 };
    m.patch(3, 40, (s, b) => { const a = b * TAU, r = 0.2 + 0.015 * Math.sin(s * Math.PI); return [Math.sin(a) * r, TIE - 0.05 + 0.11 * s, Math.cos(a) * r]; }, rb);
    for (const sd of [-1, 1]) {
      m.patch(26, 4, (s, b) => {
        const w = (b - 0.5) * 0.15 * (0.55 + 0.45 * Math.sin(Math.PI * s));
        return [sd * 0.44 * Math.sin(Math.PI * s), TIE + 0.03 + 0.1 * Math.sin(TAU * s) + 0.05 * Math.sin(Math.PI * s) + w * 0.65, 0.25 + 0.07 * Math.sin(Math.PI * s) + w * 0.75];
      }, rb);
      m.patch(16, 4, (s, b) => {
        const w = (b - 0.5) * 0.12 * (0.6 + 0.4 * s);
        return [sd * (0.02 + 0.2 * s) + w, TIE - 0.5 * s - 0.1 * Math.abs(b - 0.5) * smooth(0.85, 1, s), 0.25 + 0.27 * Math.pow(s, 0.8) + 0.03 * Math.sin(s * 8 + sd)];
      }, rb);
    }
    m.ellipsoid([0, TIE + 0.01, 0.25], frame([0, 1, 0], 0), 0.065, 0.065, 0.05, rb);
    return m;
  }

  // Kelebek kanat çevresi: kökten dışa yelpaze
  function buildWing() {
    const m = new Mesh();
    const shapes = [
      [[0.02, 0.06], [0.3, 0.42], [0.68, 0.76], [0.98, 0.84], [1.04, 0.66], [0.94, 0.38], [0.84, 0.12], [0.5, 0.0], [0.03, -0.04]],
      [[0.02, 0.02], [0.45, 0.04], [0.8, -0.02], [0.9, -0.26], [0.78, -0.52], [0.52, -0.7], [0.3, -0.64], [0.14, -0.36], [0.02, -0.12]],
    ];
    shapes.forEach((S, n) => {
      const cat = (t) => {
        const f = t * (S.length - 1), i = Math.min(S.length - 2, Math.floor(f)), k = f - i;
        const p = [S[Math.max(0, i - 1)], S[i], S[i + 1], S[Math.min(S.length - 1, i + 2)]];
        return [0, 1].map((c) => 0.5 * (2 * p[1][c] + (p[2][c] - p[0][c]) * k + (2 * p[0][c] - 5 * p[1][c] + 4 * p[2][c] - p[3][c]) * k * k + (3 * p[1][c] - p[0][c] - 3 * p[2][c] + p[3][c]) * k * k * k));
      };
      m.patch(8, 28, (r, b) => { const e = cat(b); return [e[0] * r, n * -0.01 + 0.05 * r * r, -e[1] * r]; }, { mat: MAT.wing, t0: -9, seed: n });
    });
    return m;
  }
  function buildBody() {
    const m = new Mesh(), F = frame([0, 0, 1], 0), o = { mat: MAT.body, t0: -9 };
    m.ellipsoid([0, 0, 0.12], F, 0.05, 0.36, 0.05, o);
    m.ellipsoid([0, 0.02, -0.26], F, 0.055, 0.07, 0.055, o);
    for (const s of [-1, 1]) m.tube([[0, 0.02, -0.3], [s * 0.08, 0.06, -0.44], [s * 0.18, 0.08, -0.58]], 0.014, o);
    return m;
  }

  const FLY_LOOP = 16;
  const T_PRE = 6.6;        // kelebeğin ilk sahnenin üstünde uçtuğu süre
  const T_HUSH = -2.1;      // müzik kısılmaya başlar (1.6 sn), buket belirene dek ~1.6 sn sessizlik
  const T_SONG = 1.1;       // buketin belirmeye başladığı an: şarkı girer
  const T_WIPED = 1.1;      // ilk sahnenin tamamen silindiği an
  const CAM = { fov: 30, dist: 6.15, look: -0.23, pit: 9 };
  // Giriş rotası: [zaman, ekran x, ekran y (0..1), boy]. Son nokta buket sahnesinin başına bağlanır.
  const FLY_IN = [
    [-6.6, -0.09, 0.44, 0.10], [-5.9, 0.12, 0.31, 0.10], [-5.2, 0.31, 0.42, 0.10], [-4.6, 0.43, 0.56, 0.11], [-4.05, 0.505, 0.615, 0.115],
    [-3.5, 0.540, 0.605, 0.115], [-2.95, 0.63, 0.545, 0.125], [-2.35, 0.82, 0.44, 0.16], [-1.8, 0.80, 0.20, 0.22], [-1.25, 0.53, 0.13, 0.26],
    [-0.75, 0.25, 0.25, 0.27], [-0.35, 0.07, 0.52, 0.27],
  ].map(([t, x, y, k]) => {
    const h = CAM.dist * Math.tan(rad(CAM.fov / 2)), a = rad(CAM.pit), vy = (1 - 2 * y) * h;
    return [t, (2 * x - 1) * h, CAM.look + Math.cos(a) * vy, -Math.sin(a) * vy, k];
  });
  function flyIn(t) {
    const P = FLY_IN, n = P.length, at = (i) => (i < n ? P[Math.max(0, i)] : [(i - n) * 0.3, ...flyPos((i - n) * 0.3), 0.27]);
    let i = 0; while (i < n - 1 && P[i + 1][0] <= t) i++;
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), dt = c[0] - b[0], u = clamp((t - b[0]) / dt, 0, 1), u2 = u * u, u3 = u2 * u;
    return [1, 2, 3, 4].map((k) => {
      const m0 = i > 0 ? ((c[k] - a[k]) / (c[0] - a[0])) * dt : c[k] - b[k], m1 = ((d[k] - b[k]) / (d[0] - b[0])) * dt;
      return (2 * u3 - 3 * u2 + 1) * b[k] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * c[k] + (u3 - u2) * m1;
    });
  }
  const flySize = (t) => (t < 0 ? flyIn(t)[3] : 0.27);
  function flyPos(t) {
    if (t < 0) return flyIn(t).slice(0, 3);
    const k = smooth(0, T_BUILD, t);
    const a = Math.PI * 0.98 - (TAU / FLY_LOOP) * t - 5.3 * smooth(-1.3, T_BUILD + 1, t);
    const w = (TAU / FLY_LOOP) * t, r = lerp(1.75, 1.22, k) + 0.1 * Math.sin(w * 3) * k;
    return [Math.cos(a) * r, lerp(-1.15, 0.86, k) + (0.17 * Math.sin(w * 2) + 0.05 * Math.sin(w * 7)) * k, Math.sin(a) * r * 0.95];
  }

  class BouquetScene {
    constructor(shared) {
      this.id = "buket";
      this.readyLabel = "Senin için bir buket";
      this.hint = METIN.ipucuBuket;
      this.readyAt = 6.2;
      this.bloom = 0.22;
      this.zoomable = true;
      this.sh = shared;

      const mesh = buildBouquet();
      this.mesh = mesh.upload();
      this.wing = buildWing().upload();
      this.body = buildBody().upload();
      this._buildDust(mesh);
      this._buildGlyphs();

      this.solid = program(`
        layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aUV;
        layout(location=3) in vec3 aI; layout(location=4) in vec3 aO;
        uniform mat4 uVP,uM; uniform float uT;
        out vec3 vN,vP,vL; out vec2 vUV; out float vAge; out float vMat,vSd;
        void main(){
          vAge=uT-aI.y; float x=clamp(vAge/.95,0.,1.)-1.;
          float g=(aI.x<.5||aI.x==8.)?1.:1.+2.2*x*x*x+1.2*x*x;
          vec3 p=aO+(aP-aO)*max(g,.001);
          vec4 w=uM*vec4(p,1.); vP=w.xyz; vL=p; vN=mat3(uM)*aN; vUV=aUV; vMat=aI.x; vSd=aI.z;
          gl_Position=uVP*w; }`, HASH + `
        in vec3 vN,vP,vL; in vec2 vUV; in float vAge; in float vMat,vSd;
        uniform float uT; uniform vec3 uEye;
        layout(location=0) out vec4 oC; layout(location=1) out vec4 oM;
        void main(){
          int m=int(vMat+.5); float vSeed=floor(vSd*64.+.5)/64.;
          if(vAge<0.) discard;
          vec3 V=normalize(uEye-vP), N=normalize(vN); bool back=dot(N,V)<0.; if(back) N=-N;
          vec3 L=normalize(vec3(-.42,.62,.78));
          float d=dot(N,L), dif=pow(clamp(.5+.5*d,0.,1.),1.5), rim=pow(1.-max(dot(N,V),0.),3.);
          float spec=pow(max(dot(N,normalize(L+V)),0.),36.);
          float s=vUV.x, v=vUV.y, av=abs(v); vec3 c; float deep=smoothstep(.66,1.08,length(vL)); float glit=0.;
          if(m==0){
            if(vAge<hash(floor(vL.xy*60.)+floor(vL.z*60.))*.32) discard;
            float pl=.5+.5*sin(atan(vL.x,vL.z)*(vSeed>4.?22.:30.)+vSeed);
            c=mix(vec3(.66,.36,.43),vec3(.92,.60,.66),.35+.4*pl);
            if(vSeed>4.) c=mix(c,vec3(1.,.60,.67),.55);
            else { c=mix(c*.62,c,smoothstep(.0,.30,s)); c=mix(c,vec3(1.,.90,.92),.8*smoothstep(.955,.985,s)); }
            deep=1.;
          } else if(m==1||m==2){
            float q=v; vec3 lo=m==1?vec3(.27,.06,.09):vec3(.34,.21,.10), hi=m==1?vec3(.98,.55,.54):vec3(1.,.90,.68);
            float k=smoothstep(.50,1.,s)*(.66+.34*q)+.09*sin(vSeed*2.4);
            c=mix(lo,hi,clamp(k,0.,1.)); c=mix(c,hi*1.1,.6*smoothstep(.90,1.,s));
          } else if(m==3){
            float edge=max(smoothstep(.60,.93,av),smoothstep(.86,1.,s));
            vec3 mid=mix(vec3(.98,.33,.62),vec3(.80,.09,.36),smoothstep(.62,.0,av)*smoothstep(.95,.35,s));
            c=mix(mid,vec3(1.,.95,.98),edge);
            c=mix(c,vec3(.72,.05,.30),.55*exp(-pow(v/.07,2.))*smoothstep(.98,.6,s));
            c=mix(c,vec3(.80,.88,.58),smoothstep(.20,.04,s));
            vec2 g=vec2(s*24.,v*7.+vSeed); vec2 id=floor(g), f=fract(g)-.5-.32*(vec2(hash(id),hash(id+7.))-.5);
            float sp=smoothstep(.27,.17,length(f*vec2(1.,1.15)))*step(.42,hash(id+3.))*smoothstep(.12,.22,s)*smoothstep(.80,.58,s)*smoothstep(.80,.55,av);
            c=mix(c,vec3(.42,.02,.18),sp*.85);
            float gh=hash(floor(vec2(s*30.,v*9.))+vSeed*3.1); glit=step(.975,gh)*pow(.5+.5*sin(uT*2.2+gh*900.),4.);
          } else if(m==4) c=vec3(.86,.93,.66);
          else if(m==5) c=vec3(.93,.40,.06)*(.75+.35*hash(floor(vUV*14.)));
          else if(m==6) c=vec3(.60,.28,.44);
          else if(m==7){ c=mix(vec3(.10,.30,.13),vec3(.26,.56,.25),.5*s+.3*av); c=mix(c,vec3(.55,.75,.42),.6*exp(-pow(v/.09,2.))); }
          else if(m==8) c=mix(vec3(.90,.86,.86),vec3(1.),dif);
          else if(m==9){ c=vec3(.05,.15,.07)*(.6+.8*noise(vL.xy*13.+vL.z*9.)); deep=1.; }
          else if(m==10){
            float e=smoothstep(.70,.93,s); c=mix(vec3(.02,.22,.84),vec3(.12,.52,1.),smoothstep(.1,.6,s)*(1.-e));
            c=mix(c,vec3(.02,.05,.22),e*.92);
            c=mix(c,vec3(.02,.12,.45),.55*smoothstep(.42,.5,abs(fract(v*7.)-.5)));
            c=mix(c,vec3(.95),step(length(vec2((s-.90)*8.,(fract(v*15.)-.5)*1.3)),.38)); deep=1.; dif=.75+.25*dif;
          } else { c=vec3(.16,.11,.10); deep=1.; }
          float lit=.26+1.02*dif; if(back&&m==0) lit*=1.12;
          c*=lit*mix(.34,1.,deep);
          if(m==3||m==8) c+=spec*.35; if(m==10) c+=spec*.18;
          c+=rim*.10*c+glit*.9;
          float fresh=exp(-max(vAge,0.)*(m==0?1.7:1.25)); if(m<9) c=mix(c,vec3(1.,.80,.84)*(.45+.65*dif),fresh*.88);
          oC=vec4(clamp(c,0.,1.),1.); oM=vec4(float(m)/16.,0.,0.,1.); }`);

      // Hücre başına bir karakter
      this.post = program(VS_QUAD, HASH + `
        in vec2 vUv; uniform sampler2D uC,uM,uD,uG; uniform vec2 uGrid,uNF; uniform float uLen[12]; uniform float uOut,uT; out vec4 o;
        float lin(float z){ return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-(z*2.-1.)*(uNF.y-uNF.x)); }
        float dc(ivec2 c){ c=clamp(c,ivec2(0),ivec2(uGrid)-1)*2; return lin(min(texelFetch(uD,c,0).r,texelFetch(uD,c+1,0).r)); }
        void main(){
          vec2 g=vUv*uGrid; ivec2 ce=ivec2(g); vec2 f=fract(g);
          float h=hash(vec2(ce)+.5), k=uOut*1.35-h*.8-(1.-vUv.y)*.35;
          if(uOut>0.&&k>.16) discard;
          vec3 c=vec3(0.); float a=0.,mt=0.;
          for(int j=0;j<2;j++) for(int i=0;i<2;i++){ ivec2 q=ce*2+ivec2(i,j); vec4 t=texelFetch(uC,q,0); if(t.a>.5){ c+=t.rgb; a+=1.; mt=max(mt,texelFetch(uM,q,0).r);} }
          if(a<1.5) discard; c/=a;
          float z=dc(ce), n=min(min(dc(ce+ivec2(1,0)),dc(ce-ivec2(1,0))),min(dc(ce+ivec2(0,1)),dc(ce-ivec2(0,1))));
          c*=1.-.58*smoothstep(.05,.13,z-n);
          int m=int(mt*16.+.5); float row=uGrid.y-1.-float(ce.y);
          float ix=mod(float(ce.x)+row*5.,uLen[m]);
          float ink=texture(uG,vec2((ix+f.x)/32.,(float(m)+1.-f.y)/12.)).a;
          c=pow(c,vec3(.92)); c=c*.70+c*ink*.62+ink*.035;
          if(uOut>0.) c=mix(c,vec3(1.,.72,.86),smoothstep(-.12,.14,k));
          o=vec4(c,1.); }`);

      this.dust = program(`
        layout(location=0) in vec3 aP; layout(location=1) in vec3 aT; layout(location=2) in vec4 aR; layout(location=3) in vec3 aV;
        uniform mat4 uVP,uM; uniform float uT; out float vA; out vec3 vC; out float vZ;
        void main(){
          float age=aR.y>0.?mod(uT-aR.x,aR.y):uT-aR.x, life=aR.z;
          vA=0.; gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=0.; vC=vec3(1.); vZ=0.;
          if(age<0.||age>life||(aR.y>0.&&uT<${(T_BUILD + 1).toFixed(1)})) return;
          float k=age/life; vec3 p=aP+aV*(1.-exp(-age*2.2))+vec3(0.,-.10*age*age,0.);
          if(aR.w>.5) p=mix(p,(uM*vec4(aT,1.)).xyz,smoothstep(.25,1.,k));
          vec4 c=uVP*vec4(p,1.); gl_Position=c; vZ=c.w;
          vA=smoothstep(0.,.05,k)*(aR.w>.5?1.-.3*k:pow(1.-k,1.4)); vC=mix(vec3(.62,.86,1.),vec3(1.,.86,.88),smoothstep(.05,.6,k));
          gl_PointSize=mix(3.4,2.,k); }`, `
        in float vA; in vec3 vC; in float vZ; uniform sampler2D uD; uniform vec2 uNF; uniform float uSize; out vec4 o;
        void main(){ float z=texture(uD,gl_FragCoord.xy/uSize).r;
          float l=2.*uNF.x*uNF.y/(uNF.y+uNF.x-(z*2.-1.)*(uNF.y-uNF.x)); if(vZ>l+.02) discard; o=vec4(vC*vA,vA); }`);
      this.reset();
    }

    get label() { return this.t < 0 ? "Mavi bir kelebek geliyor..." : "Kelebek buketi örüyor..."; }

    // Kelebeğin ekrandaki yeri; ilk sahne bu noktanın çevresinden silinir
    screen() {
      const t = this.t, p = flyPos(t), m = this.vp || this._camera(0).vp;
      const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
      return {
        x: 0.5 + (m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w / 2, y: 0.5 - (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w / 2,
        r: 0.40 * smooth(-3.1, -1.5, t), rest: 0.9 * smooth(0.15, T_WIPED - 0.15, t), end: t >= T_WIPED,
      };
    }

    _camera(z) {
      const dist = lerp(CAM.dist, 2.6, z), look = lerp(CAM.look, 0.24, z), pit = rad(lerp(CAM.pit, 17, z)) + this.pitch;
      const view = mul(trans(0, 0, -dist), mul(rotX(pit), trans(0, -look, 0)));
      return { vp: mul(persp(rad(CAM.fov), 0.5, 12), view), eye: [0, look + Math.sin(pit) * dist, Math.cos(pit) * dist] };
    }

    _buildGlyphs() {
      const D = METIN.doku, rows = [D.kagit, D.gul, D.krem, D.zambak, D.zambak, D.zambak, D.zambak, D.yaprak, D.kurdele, D.yaprak, D.kelebek, D.kelebek];
      const cw = 15, ch = 24, cv = document.createElement("canvas");
      cv.width = 32 * cw; cv.height = 12 * ch;
      const c = cv.getContext("2d");
      c.font = 'bold 23px Consolas, "Courier New", monospace';
      c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#fff";
      this.lens = new Float32Array(12);
      rows.forEach((w, r) => {
        const chars = Array.from(w || "*").slice(0, 32);
        this.lens[r] = chars.length;
        chars.forEach((x, i) => {
          c.save(); c.beginPath(); c.rect(i * cw, r * ch, cw, ch); c.clip();
          c.fillText(x, (i + 0.5) * cw, (r + 0.54) * ch, cw); c.restore();
        });
      });
      this.glyphs = canvasTexture(cv, false);
    }

    _buildDust(mesh) {
      const R = rng(5), out = [], n = mesh.v.length / 14, order = [];
      for (let i = 0; i < n; i += 3) order.push(i);
      order.sort((a, b) => mesh.v[a * 14 + 9] - mesh.v[b * 14 + 9]);
      const ts = order.map((i) => mesh.v[i * 14 + 9]);
      const vel = (k) => { const a = R() * TAU, y = R() * 2 - 1, q = Math.sqrt(1 - y * y), s = k * Math.pow(R(), 0.8); return [Math.cos(a) * q * s, y * s, Math.sin(a) * q * s]; };
      for (let k = 0; k < 9000; k++) {
        const te = Math.pow(R(), 0.85) * T_BUILD, life = 0.8 + R() * 0.8, p = flyPos(te), aim = R() < 0.62 && te > 0.2;
        let lo = 0, hi = ts.length - 1; const want = te + life * 0.8 + (R() - 0.5) * 0.4;
        while (lo < hi) { const mid = (lo + hi) >> 1; if (ts[mid] < want) lo = mid + 1; else hi = mid; }
        const i = order[clamp(lo + Math.floor((R() - 0.5) * 1500), 0, order.length - 1)] * 14;
        out.push(...p, mesh.v[i], mesh.v[i + 1], mesh.v[i + 2], te, 0, life, aim ? 1 : 0, ...vel(0.85));
      }
      for (let k = 0; k < 2600; k++) {
        const te = R() * FLY_LOOP;
        out.push(...flyPos(te + FLY_LOOP), 0, 0, 0, te, FLY_LOOP, 0.6 + R() * 1.1, 0, ...vel(0.3));
      }
      // Girişte kelebeğin ardında bıraktığı ışıklı iz
      for (let k = 0; k < 7000; k++) {
        const te = -T_PRE * (1 - Math.pow(R(), 0.8)), z = flySize(te) / 0.27;
        if (Math.hypot(...sub(flyPos(te + 0.02), flyPos(te))) / 0.02 < R() * 3.2) continue; // yavaşken iz seyrek
        out.push(...flyPos(te), 0, 0, 0, te, 0, 0.5 + R() * 1.3 * (0.5 + 0.5 * z), 0, ...vel(0.34 * z));
      }
      this.dustVao = vao(new Float32Array(out), [[0, 3], [1, 3], [2, 4], [3, 3]]);
    }

    reset() { this.t = 0; this.yaw = 0; this.pitch = 0; this.zoom = 0; this.userZoom = false; this.out = 0; }

    hit(p) { return Math.hypot(p.x - 0.5, (p.y - 0.42) * 0.9) < 0.44; }

    render(main, first) {
      const t = this.t, sh = this.sh;
      if (!this.userZoom) {
        const c = (t - 6.5) % 17;
        this.zoom = t > 6.5 ? 0.86 * smooth(1.2, 4.2, c) * (1 - smooth(8.5, 11.5, c)) : 0;
      }
      const NF = [0.5, 12], { vp, eye } = this._camera(this.zoom);
      this.vp = vp;
      const M = rotY(0.36 * t + this.yaw);

      bind(sh.low);
      gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
      gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]); gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 0]); gl.clearBufferfv(gl.DEPTH, 0, [1]);
      this.solid.use().m("uVP", vp).m("uM", M).f("uT", t).f("uEye", ...eye);
      if (t > 0) { gl.bindVertexArray(this.mesh.v); gl.drawElements(gl.TRIANGLES, this.mesh.n, gl.UNSIGNED_INT, 0); }

      // Kelebek
      const p = flyPos(t), q = flyPos(t + 0.06), k = flySize(t);
      p[1] += 0.185 * k * Math.sin(t * 9);
      const fwd = norm(sub(q, p)), up0 = norm([0.15, 0.62, 0.8]), X = norm(cross(fwd, up0)), Y = cross(X, fwd), Z = fwd.map((x) => -x);
      const flap = 0.28 + 0.75 * (0.5 + 0.5 * Math.sin(t * (t < T_BUILD ? 17 : 11)));
      for (const s of [-1, 1]) {
        const c = Math.cos(flap), n = Math.sin(flap);
        const wx = [0, 1, 2].map((i) => X[i] * s * c + Y[i] * n), wy = [0, 1, 2].map((i) => Y[i] * c - X[i] * s * n);
        this.solid.m("uM", basis(wx, wy, Z, p, k));
        gl.bindVertexArray(this.wing.v); gl.drawElements(gl.TRIANGLES, this.wing.n, gl.UNSIGNED_INT, 0);
      }
      this.solid.m("uM", basis(X, Y, Z, p, k));
      gl.bindVertexArray(this.body.v); gl.drawElements(gl.TRIANGLES, this.body.n, gl.UNSIGNED_INT, 0);
      gl.disable(gl.DEPTH_TEST);

      bind(main);
      gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, first ? gl.ZERO : gl.ONE);
      this.post.use().tex("uC", 0, sh.low.colors[0]).tex("uM", 1, sh.low.colors[1]).tex("uD", 2, sh.low.depth).tex("uG", 3, this.glyphs)
        .f("uGrid", GX, GY).f("uNF", ...NF).fv("uLen", this.lens).f("uOut", this.out).f("uT", t);
      quad();
      if (this.out < 0.5) {
        gl.blendFunc(gl.ONE, gl.ONE);
        this.dust.use().m("uVP", vp).m("uM", M).f("uT", t).tex("uD", 0, sh.low.depth).f("uNF", ...NF).f("uSize", SIZE);
        gl.bindVertexArray(this.dustVao.v); gl.drawArrays(gl.POINTS, 0, this.dustVao.n);
      }
    }
  }

  // =========================================================================
  // Kelime bulutu — kalp ve isimler ortak kullanır
  // =========================================================================
  const NAME_SPAN = 2.4; // isim maskesinin kapladığı dünya genişliği

  function wordAtlas() {
    const list = [...METIN.sikSozler, ...METIN.sozler], cv = document.createElement("canvas");
    cv.width = 2048; cv.height = 1024;
    const c = cv.getContext("2d"), px = 52, row = 78, words = [];
    c.font = `500 ${px}px "Segoe UI", "Noto Sans", "Helvetica Neue", Arial, sans-serif`;
    c.textBaseline = "middle"; c.fillStyle = "#fff";
    let x = 12, y = 0;
    for (const w of list) {
      const wd = Math.min(1000, Math.ceil(c.measureText(w).width));
      if (x + wd + 24 > 2048) { x = 12; y += row; }
      if (y + row > 1024) break;
      c.fillText(w, x, y + row * 0.5, 1000);
      words.push({ uv: [(x - 6) / 2048, y / 1024, (x + wd + 6) / 2048, (y + row) / 1024], asp: (wd + 12) / row });
      x += wd + 24;
    }
    const often = METIN.sikSozler.length, short = words.map((_, i) => i).sort((a, b) => words[a].asp - words[b].asp).slice(0, 9);
    let last = -1;
    return {
      tex: canvasTexture(cv, true), words,
      // room genişliğine sığan, bir öncekinden farklı rastgele kelime
      pick(R, h, room) {
        let w = -1;
        for (let k = 0; k < 60; k++) {
          const q = R() < 0.2 ? Math.floor(R() * often) : Math.floor(R() * words.length);
          if (q !== last && words[q].asp * h <= room) { w = q; break; }
        }
        if (w < 0) do w = short[Math.floor(R() * short.length)]; while (w === last && short.length > 1); // hiçbiri sığmadı: kısalardan biri
        last = w;
        return words[w];
      },
    };
  }

  function wordVao(data) {
    const v = vao(new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), [[0, 2]]).v;
    gl.bindVertexArray(v);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    let off = 0;
    for (const [l, k] of [[1, 3], [2, 3], [3, 4], [4, 2], [5, 4]]) {
      gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, k, gl.FLOAT, false, 64, off); gl.vertexAttribDivisor(l, 1); off += k * 4;
    }
    gl.bindVertexArray(null);
    return { v, n: data.length / 16 };
  }

  // uFlat=0: kameraya dönük kelimeler (kalp). uFlat=1: harf düzlemindeki, maskeyle kırpılan kelimeler (isimler)
  const wordProgram = () => program(`
        layout(location=0) in vec2 aQ; layout(location=1) in vec3 aP; layout(location=2) in vec3 aN;
        layout(location=3) in vec4 aUV; layout(location=4) in vec2 aS; layout(location=5) in vec4 aR;
        uniform mat4 uVP; uniform float uT,uYaw,uPitch,uOut,uBeat,uScale,uFlat,uPulse; uniform vec3 uOff;
        out vec2 vUv,vL; out float vA,vS,vW,vK;
        mat3 ry(float a){ float c=cos(a),s=sin(a); return mat3(c,0.,-s,0.,1.,0.,s,0.,c); }
        mat3 rx(float a){ float c=cos(a),s=sin(a); return mat3(1.,0.,0.,0.,c,s,0.,-s,c); }
        void main(){
          float k=clamp((uT-aR.x*1.25)/1.7,0.,1.); k=1.-pow(1.-k,3.5);
          float ra=length(aP.xz), a0=atan(aP.z,aP.x), wide=1./uScale;
          float r=mix((1.2+aR.y*2.4)*wide,ra,k), a=mix(a0+(aR.z-.5)*4.2,a0,k), y=mix(aP.y*1.25+(aR.w-.5)*1.3*wide,aP.y,k);
          vec3 p=vec3(cos(a)*r,y,sin(a)*r)*uBeat;
          float e=uOut*uOut; p+=(aN*.9+(aR.yzw-.5)*1.4)*e*2.6;
          mat3 R=rx(uPitch)*ry(uYaw); p=R*p; vec3 n=R*aN;
          float front=clamp(p.z/.9+.5,0.,1.), face=smoothstep(-.35,.35,n.z);
          vS=(.62+.38*fract(aR.y*7.3))*(.14+.86*pow(front,1.5))*1.12*mix(.30,1.,mix(1.,face,k))*(.80+.20*max(dot(n,normalize(vec3(-.4,.6,.7))),0.));
          if(uFlat>.5) vS=(.66+.34*fract(aR.y*7.3))*aN.z;
          p=p*uScale+uOff; if(uFlat>.5) p+=R*vec3(aQ*aS,0.);
          float sw=mod(uT-2.6,8.)*1.7-1.7; vW=uT<2.4?0.:exp(-pow((p.x*.8-p.y*.45-sw)/.17,2.))*smoothstep(0.,.3,n.z+.1);
          vW=max(vW,uPulse*.8);
          vA=smoothstep(0.,.35,uT-aR.x*.7)*mix(.42,1.,k)*(1.-smoothstep(.35,1.,uOut));
          vUv=mix(aUV.xy,aUV.zw,vec2(aQ.x+.5,.5-aQ.y)); vL=(aP.xy+aQ*aS)/${NAME_SPAN.toFixed(1)}+.5; vK=k;
          vec4 c=uVP*vec4(p,1.); if(uFlat<.5) c.xy+=aQ*aS*vec2(uVP[0][0],uVP[1][1])*uBeat*uScale; gl_Position=c; }`, `
        in vec2 vUv,vL; in float vA,vS,vW,vK; uniform sampler2D uTex,uMask; uniform float uOut,uFlat; out vec4 o;
        void main(){ float a=texture(uTex,vUv).a; a=smoothstep(.06,.80,a)*vA;
          if(uFlat>.5) a*=mix(1.,smoothstep(.35,.65,texture(uMask,vec2(vL.x,1.-vL.y)).a),smoothstep(.90,1.,vK));
          if(a<.01) discard;
          vec3 c=mix(vec3(.20,.06,.15),vec3(1.,.60,.84),vS); c=mix(c,vec3(1.,.95,.98),clamp(vW*.9+uOut*1.2*vS,0.,1.));
          o=vec4(c*a,a); }`);

  // =========================================================================
  // SAHNE 2 — KELİMELERDEN KALP
  // =========================================================================
  const HEART_TH = 0.36;

  function heartOutline(n, soft) {
    let x = [], y = [];
    for (let i = 0; i < n; i++) {
      const t = (i / n) * TAU, s = Math.sin(t);
      x.push(s * s * s); y.push(1.12 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16);
    }
    // Eşit aralıklı noktalara indir, sonra Gauss ile sivrilikleri yumuşat
    const len = [0];
    for (let i = 0; i < n; i++) len.push(len[i] + Math.hypot(x[(i + 1) % n] - x[i], y[(i + 1) % n] - y[i]));
    const ex = [], ey = [];
    for (let i = 0, j = 0; i < n; i++) {
      const L = (i / n) * len[n];
      while (len[j + 1] < L) j++;
      const k = (L - len[j]) / (len[j + 1] - len[j] || 1);
      ex.push(lerp(x[j], x[(j + 1) % n], k)); ey.push(lerp(y[j], y[(j + 1) % n], k));
    }
    const sg = (soft / len[n]) * n, W = Math.ceil(sg * 3), blur = (a) => a.map((_, i) => {
      let s = 0, w = 0;
      for (let d = -W; d <= W; d++) { const g = Math.exp((-0.5 * d * d) / (sg * sg)); s += a[(i + d + n) % n] * g; w += g; }
      return s / w;
    });
    x = blur(ex); y = blur(ey);
    const k = 1 / Math.max(...x.map(Math.abs)), mid = (Math.max(...y) + Math.min(...y)) / 2;
    return { x: x.map((v) => v * k), y: y.map((v) => (v - mid) * k) };
  }

  // Kalp yüzeyini kelimelerle döşer. row: satır aralığı, h: kelime boyu
  function heartField(atlas, { row, h: h0, dh, seed }) {
    const R = rng(seed), O = heartOutline(720, 0.07), n = O.x.length, out = [], anchors = [];
    const edge = (px, py) => {
      let best = 9;
      for (let i = 0; i < n; i += 2) {
        const j = (i + 2) % n, ax = O.x[i], ay = O.y[i], bx = O.x[j] - ax, by = O.y[j] - ay;
        const t = clamp(((px - ax) * bx + (py - ay) * by) / (bx * bx + by * by || 1), 0, 1);
        best = Math.min(best, Math.hypot(px - ax - bx * t, py - ay - by * t));
      }
      return best;
    };
    const spans = (py) => {
      const xs = [], res = [];
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; if ((O.y[i] > py) !== (O.y[j] > py)) xs.push(lerp(O.x[i], O.x[j], (py - O.y[i]) / (O.y[j] - O.y[i]))); }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) res.push([xs[i], xs[i + 1]]);
      return res;
    };
    const thick = (px, py) => HEART_TH * Math.sqrt(clamp(edge(px, py) / 0.5, 0, 1));
    const depth = (px, py) => (spans(py).some((s) => px >= s[0] && px <= s[1]) ? thick(px, py) : 0);
    const yMax = Math.max(...O.y);
    for (let y = Math.min(...O.y) + 0.02; y < yMax - 0.008; y += row) {
      for (const [xl, xr] of spans(y)) {
        if (xr - xl < h0 * 1.55) continue; // uçta kelime sığmıyor
        // Kesit eğrisi boyunca (ön yüz + arka yüz) yürüyerek kelimeleri diz
        const M = 40, pts = [];
        for (let k = 0; k <= M; k++) { const x = lerp(xl, xr, 0.5 - 0.5 * Math.cos((k / M) * Math.PI)); pts.push([x, k % M ? thick(x, y) : 0]); }
        const loop = pts.concat(pts.slice(1, -1).reverse().map((p) => [p[0], -p[1]])), L = [0];
        for (let k = 0; k < loop.length; k++) { const a = loop[k], b = loop[(k + 1) % loop.length]; L.push(L[k] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
        const total = L[loop.length];
        let s = R() * 0.12;
        while (s < total) {
          const h = h0 + R() * dh, w = atlas.pick(R, h, Math.max(h0 * 2.4, (xr - xl) * 1.05));
          const wd = h * w.asp, c = (s + wd * 0.5) % total;
          let k = 0; while (L[k + 1] < c) k++;
          const a = loop[k], b = loop[(k + 1) % loop.length], f = (c - L[k]) / (L[k + 1] - L[k] || 1);
          const inset = Math.min(wd * 0.4, (xr - xl) * 0.5), e = 0.02;
          const p = [clamp(lerp(a[0], b[0], f), xl + inset, xr - inset), y + (R() - 0.5) * 0.008, lerp(a[1], b[1], f)];
          const nr = norm([-(depth(p[0] + e, y) - depth(p[0] - e, y)) / (2 * e), -(depth(p[0], y + e) - depth(p[0], y - e)) / (2 * e), p[2] >= 0 ? 1 : -1]);
          out.push(...p, ...nr, ...w.uv, wd, h, R(), R(), R(), R());
          anchors.push([p, nr]);
          s += wd * 0.92;
        }
      }
    }
    return { vao: wordVao(out), anchors };
  }
  const heartBeat = (t) => {
    const b = (t % 1.25) / 1.25;
    return 1 + smooth(2.4, 3.6, t) * (0.03 * Math.exp(-Math.pow((b - 0.12) / 0.06, 2)) + 0.018 * Math.exp(-Math.pow((b - 0.32) / 0.07, 2)));
  };
  const heartYaw = (t) => { const ph = Math.max(0, t - 3.6) / 13; return TAU * ph - 0.82 * Math.sin(TAU * ph); };

  class HeartScene {
    constructor(shared) {
      this.id = "kalp";
      this.label = "Kelimeler toplanıyor...";
      this.readyLabel = "Seni seviyorum ♥";
      this.hint = METIN.ipucuKalp;
      this.readyAt = 5;
      this.bloom = 0.62;
      this.atlas = shared.atlas;
      const f = heartField(this.atlas, { row: 0.047, h: 0.082, dh: 0.016, seed: 19 });
      this.field = f.vao; this.anchors = f.anchors;
      this._stars();
      this.words = wordProgram();
      this.star = starProgram();
      this.reset();
    }

    _stars() {
      const R = rng(4), on = [], amb = [];
      for (let k = 0; k < 190; k++) {
        const [p, n] = this.anchors[Math.floor(R() * this.anchors.length)];
        on.push(p[0] + n[0] * 0.03, p[1] + n[1] * 0.03, p[2] + n[2] * 0.03, 44 + R() * 56, R() * TAU, 0.7 + R() * 1.5, 16 + R() * 14);
      }
      for (let k = 0; k < 110; k++) {
        const a = R() * TAU, r = 1.0 + R() * 0.75;
        amb.push(Math.cos(a) * r, Math.sin(a) * r, (R() - 0.5) * 1.6, 30 + R() * 64, R() * TAU, 0.5 + R() * 1.1, 5 + R() * 6);
      }
      this.sOn = vao(new Float32Array(on), [[0, 3], [1, 4]]);
      this.sAmb = vao(new Float32Array(amb), [[0, 3], [1, 4]]);
    }

    reset() { this.t = 0; this.yaw = 0; this.pitch = 0; this.zoom = 0; this.out = 0; }
    hit(p) { return Math.hypot(p.x - 0.5, p.y - 0.5) < 0.42; }

    render(main) {
      const t = this.t, vp = mul(persp(rad(26), 0.5, 20), trans(0, 0, -5.2));
      const yaw = heartYaw(t) + this.yaw, pit = 0.07 * Math.sin(t * 0.5) + this.pitch, beat = heartBeat(t);
      bind(main);
      gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
      this.words.use().m("uVP", vp).f("uT", t).f("uYaw", yaw).f("uPitch", pit).f("uOut", this.out).f("uBeat", beat)
        .f("uScale", 1).f("uFlat", 0).f("uPulse", 0).f("uOff", 0, 0, 0).tex("uTex", 0, this.atlas.tex).tex("uMask", 1, this.atlas.tex);
      gl.bindVertexArray(this.field.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.field.n);
      gl.blendEquation(gl.FUNC_ADD);
      const fade = 1 - smooth(0.2, 0.9, this.out), M = mul(rotX(pit), rotY(yaw));
      this.star.use().f("uT", t).f("uCol", 1, 0.72, 0.86).m("uMVP", mul(vp, rotY(yaw * 0.12))).f("uFade", smooth(0.1, 1.2, t) * fade);
      gl.bindVertexArray(this.sAmb.v); gl.drawArrays(gl.POINTS, 0, this.sAmb.n);
      this.star.m("uMVP", mul(vp, M)).f("uFade", smooth(1.2, 2.6, t) * fade);
      gl.bindVertexArray(this.sOn.v); gl.drawArrays(gl.POINTS, 0, this.sOn.n);
    }
  }

  // =========================================================================
  // SAHNE 3 — PARLAYAN ZAMBAKLAR
  // =========================================================================
  const NS = 18, NV = 10, PETAL_V = (NS + 1) * (NV + 1);
  const FLOWERS = [
    { O: [0.05, 0.3, 0.12], axis: [0.03, 0.42, 0.9], spin: 0.5, L: 0.68, t0: 1.7, dur: 2.0, open: 1 },
    { O: [-0.31, -0.24, 0.34], axis: [-0.38, 0.3, 0.87], spin: 0.15, L: 0.62, t0: 1.25, dur: 1.9, open: 1 },
    { O: [0.33, -0.4, 0.2], axis: [0.34, 0.92, 0.16], spin: 0.3, L: 0.62, t0: 1.6, dur: 1.5, open: 0 },
  ];
  const SWAY = `vec3 sway(vec3 p){ float h=clamp((p.y+1.05)*.55,0.,1.2); h*=h;
    p.x+=h*(.045*sin(uT*.75+p.y*.9)+.016*sin(uT*1.7+p.x*2.)+uTilt*.16); p.y+=h*.012*sin(uT*1.1+1.); return p; }`;

  class LilyScene {
    constructor(shared) {
      this.id = "zambak";
      this.label = "Zambaklar açıyor...";
      this.readyLabel = "Sonsuza kadar ♥";
      this.hint = METIN.ipucuZambak;
      this.readyAt = 5;
      this.bloom = 0.5;
      this.swing = true;
      this.outTime = 3.6;   // yaklaşma + dağılma süresi
      this.outBloom = 0.42;
      this.nextAt = 0.74;   // kelimeler çiçek dağılırken gelmeye başlasın
      this.sh = shared;
      for (const f of FLOWERS) f.F = frame(f.axis, f.spin);

      const idx = [];
      for (let a = 0; a < NS; a++) for (let b = 0; b < NV; b++) { const q = a * (NV + 1) + b; idx.push(q, q + 1, q + NV + 1, q + 1, q + NV + 2, q + NV + 1); }
      const all = [];
      for (let p = 0; p < 18; p++) for (const i of idx) all.push(i + p * PETAL_V);
      this.pIdx = idx.length;
      this.pData = new Float32Array(18 * PETAL_V * 9);
      this.petals = vao(this.pData, [[0, 3], [1, 2], [2, 3], [3, 1]], new Uint16Array(all), gl.DYNAMIC_DRAW);
      this._greenery();
      this._stars();
      this.stamenData = new Float32Array(20000);
      this.stamens = vao(this.stamenData, Ribbon.layout, null, gl.DYNAMIC_DRAW);

      this.smoke = program(VS_QUAD, HASH + `
        in vec2 vUv; uniform float uT,uPulse,uZoom; layout(location=0) out vec4 o; layout(location=1) out vec4 o1;
        vec2 gr(vec2 i){ float a=6.2831*hash(i*.137+.31); return vec2(cos(a),sin(a)); }
        float gn(vec2 p){ vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);
          return .5+.72*mix(mix(dot(gr(i),f),dot(gr(i+vec2(1,0)),f-vec2(1,0)),u.x),mix(dot(gr(i+vec2(0,1)),f-vec2(0,1)),dot(gr(i+1.),f-1.),u.x),u.y); }
        float fbm(vec2 p){ return gn(p)*.62+gn(p*2.03+7.1)*.26+gn(p*4.1+3.3)*.12; }
        void main(){ vec2 p=(vUv*2.-1.)/(1.+uZoom*.9);
          vec2 w=vec2(fbm(p*1.1+vec2(uT*.045,-uT*.07)),fbm(p*1.1+vec2(5.2,1.3-uT*.055)));
          float n=fbm(p*vec2(1.5,1.0)+2.6*w+vec2(0.,-uT*.05)), n2=fbm(p*vec2(2.1,1.2)-2.2*w+vec2(9.,-uT*.06));
          float g=smoothstep(.40,.60,gn(p*1.3+vec2(3.,-uT*.04))), g2=smoothstep(.40,.62,gn(p*1.5+vec2(13.,uT*.03)));
          float veil=smoothstep(.47,.70,n)*(.30+.70*g);
          float e=exp(-pow((n-.52)/.013,2.))*g+.8*exp(-pow((n2-.50)/.011,2.))*g2+.5*exp(-pow((n-.60)/.010,2.))*g2;
          float d=length(p-vec2(.05,-.9)), rv=smoothstep(0.,.7,(uT-.9)*.9-d*.55);
          float m=rv*smoothstep(1.55,.80,length(p*vec2(.95,.85)));
          vec3 c=vec3(.60,.25,.38)*veil+vec3(.78,.48,.60)*e*.62; o=vec4(c*m*(1.+uPulse*.8)*(1.-.75*uZoom),1.); o1=vec4(0.); }`);

      this.ribbon = program(`
        layout(location=0) in vec3 aP; layout(location=1) in vec3 aD; layout(location=2) in vec4 aA; layout(location=3) in vec2 aB;
        uniform mat4 uVP; uniform float uT,uTilt; out float vV,vS,vG,vY; out float vK; ` + SWAY + `
        void main(){ // aA: v,s,genişlik,tür  aB: t0,süre
          float x=clamp((uT-aB.x)/aB.y,0.,1.); vG=(1.-pow(1.-x,2.5))*1.02;
          vec3 p=sway(aP), q=sway(aP+aD*.02); vec2 T=normalize((q-p).xy+1e-5), n=vec2(-T.y,T.x);
          float w=aA.z*(aA.w<2.5?smoothstep(-.005,.12,vG-aA.y+.02):1.);
          vV=aA.x; vS=aA.y; vK=aA.w; vY=aP.y; p.xy+=n*aA.x*w; gl_Position=uVP*vec4(p,1.); }`, `
        in float vV,vS,vG,vY; in float vK; uniform float uT,uPulse; layout(location=0) out vec4 o; layout(location=1) out vec4 o1;
        void main(){ if(vS>vG) discard; float a=abs(vV), base=smoothstep(-.35,-1.,vY), tip=vG<1.?exp(-(vG-vS)*22.):0.; vec3 c; float al;
          if(vK<.5){ c=mix(vec3(.22,.30,.17),vec3(.47,.52,.35),1.-a*a); al=.85; }
          else if(vK<1.5){ float r=smoothstep(.66,.98,a), m=exp(-pow(vV/.13,2.)); c=mix(vec3(.08,.20,.10),vec3(.28,.46,.24),r*.8+m*.65); al=.62; }
          else if(vK<2.5){ c=mix(vec3(.50,.44,.24),vec3(.50,.30,.32),vS)*.5; al=.25; }
          else if(vK<3.5){ c=mix(vec3(.74,.72,.56),vec3(.62,.74,.54),vS)*(1.-.35*a*a); al=.86; }
          else { c=vec3(.95,.50,.12)*(1.15-.5*a); al=.92; }
          if(vK<2.5) c+=base*vec3(.22,.20,.11)*(1.-.5*a)+tip*vec3(.7,.8,.5);
          o=vec4(c*(1.+uPulse*.5),al); o1=vec4(0.); }`);

      this.petal = program(`
        layout(location=0) in vec3 aP; layout(location=1) in vec2 aUV; layout(location=2) in vec3 aN; layout(location=3) in float aSeed;
        uniform mat4 uVP; uniform float uT,uTilt; uniform vec3 uO; out vec2 vUV; out vec3 vN,vP; out float vSd; ` + SWAY + `
        void main(){ vec3 p=aP+(sway(uO)-uO); vP=p; vN=aN; vUV=aUV; vSd=aSeed; gl_Position=uVP*vec4(p,1.); }`, HASH + `
        in vec2 vUV; in vec3 vN,vP; in float vSd; uniform float uT,uBloom,uFill,uPulse,uBud,uZoom; layout(location=0) out vec4 o; layout(location=1) out vec4 o1;
        void main(){ float s=vUV.x, v=vUV.y, a=abs(v), vSeed=floor(vSd*64.+.5)/64.;
          if(s>uFill) discard;
          float wv=fwidth(v)*1.9, ws=fwidth(s)*1.9;
          float rim=max(smoothstep(1.-max(wv,.05)*1.35,1.-wv*.35,a)*smoothstep(.02,.12,s),smoothstep(1.-max(ws,.025)*1.3,1.,s));
          float fr=pow(1.-abs(normalize(vN).z),2.);
          float body=.5+.5*smoothstep(.1,.95,a);
          vec3 c=mix(vec3(.42,.11,.24),vec3(.74,.27,.48),body*.55+.35*fr)*.78;
          c+=vec3(.20,.13,.40)*fr*.75;
          float mott=noise(vec2(s*7.+vSeed*3.,v*2.5+uT*.10)); c*=.62+.72*mott;
          float vein=pow(.5+.5*cos(v*22.+sin(s*5.)*1.2),9.)*smoothstep(.1,.35,s)*smoothstep(.98,.6,s); c+=vec3(.55,.26,.42)*vein*.42;
          float mid=exp(-pow(v/.085,2.))*smoothstep(.98,.35,s); c+=vec3(.75,.50,.62)*mid*mix(.55,.8,uBud);
          float th=smoothstep(.40,.06,s)*(1.-.75*uBud); th*=1.-.62*uZoom; c=mix(c,vec3(.90,.80,.76),th*.80); c*=1.-.30*uZoom;
          float ca=pow(.5+.5*sin(s*11.+v*4.+vSeed*2.-uT*1.3),8.)*noise(vec2(s*9.,v*4.+vSeed)); c+=vec3(.75,.42,.62)*ca*.5;
          c=mix(c,vec3(1.10,.90,1.02),clamp(rim,0.,1.)*.92);
          float young=1.-uBloom; c=mix(c,vec3(1.15,.92,1.02),young*young*(1.-uBud)*.75);
          float head=uFill<1.02?exp(-(uFill-s)*14.):0.; c+=vec3(.9,.7,.8)*head;
          o=vec4(c*(1.+uPulse*.6),mix(.60,.95,max(rim,th))); o1=vec4(0.); }`);

      // Her hücre parlaklığa göre uzayan bir ışık çizgisi
      this.post = program(VS_QUAD, HASH + `
        in vec2 vUv; uniform sampler2D uC; uniform vec2 uGrid; uniform float uOut; out vec4 o;
        void main(){ vec2 g=vUv*uGrid; ivec2 c=ivec2(g)*2; vec2 f=fract(g)-.5;
          // Dağılma: hücreler dıştan merkeze doğru parlayıp söner
          float q=uOut*2.0-hash(floor(g)+.5)*.75-(1.-min(length(vUv-.5)*1.5,1.))*.6; if(uOut>0.&&q>.22) discard;
          vec3 a=(texelFetch(uC,c,0).rgb+texelFetch(uC,c+ivec2(1,0),0).rgb+texelFetch(uC,c+ivec2(0,1),0).rgb+texelFetch(uC,c+1,0).rgb)*.25;
          vec3 h=texture(uC,vUv).rgb; float l=clamp(dot(a,vec3(.35,.45,.2))*1.25,0.,1.);
          vec2 r=vec2(mix(.13,.62,smoothstep(.02,.75,l)),mix(.10,.30,smoothstep(.0,.9,l)));
          vec2 d=abs(f)-r; float m=smoothstep(.10,-.10,d.x)*smoothstep(.09,-.09,d.y);
          vec3 k=h*.46+a*m*1.05; k=k/(1.+.12*k); if(uOut>0.) k=mix(k,vec3(1.,.80,.92)*(.25+l)*m*1.3,smoothstep(-.12,.16,q)); o=vec4(k,1.); }`);
      this.star = starProgram();
      this.reset();
    }

    _greenery() {
      const R = rng(31), rb = new Ribbon();
      const bez = (a, b, c, d, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [0, 1, 2].map((k) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]); });
      const leafW = (w) => (s) => w * Math.pow(Math.sin(Math.PI * Math.pow(clamp(s, 0.002, 1), 0.62)), 0.85);
      // İnce otlar (en arkada)
      for (let k = 0; k < 46; k++) {
        const x = 0.09 + (R() - 0.5) * 0.12, a = (R() - 0.5) * 1.75, h = 0.45 + R() * 1.0;
        const e = [x + Math.sin(a) * h * 0.85, -1.05 + Math.cos(a * 0.8) * h * 1.15, -0.2 + R() * 0.3];
        rb.add(bez([x, -1.08, 0], [x + (R() - 0.5) * 0.1, -0.8, 0], [lerp(x, e[0], 0.55) + (R() - 0.5) * 0.18, lerp(-1, e[1], 0.7), e[2]], [e[0] + (R() - 0.5) * 0.12, e[1], e[2]], 26), () => 0.0042, 2, 0.15 + R() * 1.1, 1.3 + R() * 0.9);
      }
      // Dip yaprakları
      const leaves = [[-0.52, -0.42, 0.055], [-0.4, -0.66, 0.05], [-0.24, -0.26, 0.05], [-0.1, -0.4, 0.045], [0.62, -0.2, 0.058], [0.66, -0.52, 0.05], [0.44, -0.62, 0.05], [0.3, -0.3, 0.045], [-0.58, -0.78, 0.045], [0.74, -0.76, 0.04]];
      leaves.forEach(([x, y, w], k) => rb.add(bez([0.1, -1.1, 0.02], [0.1 + x * 0.12, -0.9, 0.05], [lerp(0.1, x, 0.5), lerp(-1, y, 0.72), 0.08], [x, y, 0.05], 24), leafW(w), 1, 0.35 + k * 0.09, 1.3));
      // Saplar
      const [A, B, C] = FLOWERS.map((f) => f.O);
      rb.add(bez([0.12, -1.12, 0.05], [0.12, -0.7, 0.06], [0.07, -0.2, 0.06], [A[0], A[1] + 0.02, A[2] - 0.02], 34), (s) => lerp(0.05, 0.024, s), 0, 0.0, 1.9);
      rb.add(bez([0.1, -0.95, 0.06], [0.06, -0.7, 0.1], [-0.12, -0.5, 0.2], [B[0], B[1], B[2] - 0.02], 24), (s) => lerp(0.032, 0.02, s), 0, 0.55, 1.1);
      rb.add(bez([0.14, -0.95, 0.06], [0.18, -0.75, 0.1], [0.27, -0.6, 0.15], [C[0], C[1] + 0.03, C[2]], 24), (s) => lerp(0.032, 0.022, s), 0, 0.6, 1.1);
      // Üst yaprak
      rb.add(bez([0.08, 0.0, 0.08], [0.2, 0.06, 0.1], [0.42, 0.14, 0.1], [0.62, 0.3, 0.05], 24), leafW(0.055), 1, 1.35, 1.1);
      this.green = vao(new Float32Array(rb.v), Ribbon.layout);
    }

    _stars() {
      const R = rng(8), on = [], amb = [];
      for (let k = 0; k < 80; k++) {
        const f = FLOWERS[R() < 0.42 ? 0 : R() < 0.75 ? 1 : 2], p = Math.floor(R() * 6), P = lilyPath(f.open, p % 2, 0.79);
        const w = place(f.O, f.F, lilyPoint(P, 0.3 + R() * 0.65, R() * 1.7 - 0.85, (p / 6) * TAU, p % 2, f.open, f.L, p, 1.2));
        on.push(w[0], w[1], w[2] + 0.03, 16 + R() * 22, R() * TAU, 0.8 + R() * 1.5, 8 + R() * 10);
      }
      for (let k = 0; k < 60; k++) amb.push((R() - 0.5) * 2.1, (R() - 0.5) * 2.0, -0.2, 18 + R() * 28, R() * TAU, 0.4 + R() * 0.9, 6 + R() * 8);
      this.sOn = vao(new Float32Array(on), [[0, 3], [1, 4]]);
      this.sAmb = vao(new Float32Array(amb), [[0, 3], [1, 4]]);
    }

    reset() { this.t = 0; this.yaw = 0; this.pitch = 0; this.zoom = 0; this.out = 0; this.pulse = 0; this.focus = null; }
    hit(p) { return this._pick(p).d < 0.3; }
    onLeave(p) { this.focus = this._pick(p).f; }

    // Dokunulan noktaya en yakın açık zambak
    _pick(p) {
      let best = { d: 9, f: FLOWERS[0] };
      for (const f of FLOWERS) {
        if (!f.open || !this.vp) continue;
        const w = this._center(f), v = this.vp, k = v[3] * w[0] + v[7] * w[1] + v[11] * w[2] + v[15];
        const x = (v[0] * w[0] + v[4] * w[1] + v[8] * w[2] + v[12]) / k, y = (v[1] * w[0] + v[5] * w[1] + v[9] * w[2] + v[13]) / k;
        const d = Math.hypot(p.x - (x * 0.5 + 0.5), p.y - (0.5 - y * 0.5));
        if (d < best.d) best = { d, f };
      }
      return best;
    }
    // Çiçeğin salınımla birlikte o anki merkezi (gölgelendiricideki sway ile aynı)
    _center(f) {
      const t = this.t, [x, y, z] = f.O, h = Math.pow(clamp((y + 1.05) * 0.55, 0, 1.2), 2);
      const a = norm(f.axis), tilt = clamp(this.yaw, -1.2, 1.2);
      return [x + h * (0.045 * Math.sin(t * 0.75 + y * 0.9) + 0.016 * Math.sin(t * 1.7 + x * 2) + tilt * 0.16) + a[0] * f.L * 0.3,
        y + h * 0.012 * Math.sin(t * 1.1 + 1) + a[1] * f.L * 0.3, z + a[2] * f.L * 0.3];
    }

    _update(t) {
      const D = this.pData, st = new Ribbon(this.stamenData);
      this.order = [];
      FLOWERS.forEach((f, n) => {
        const x = clamp((t - f.t0) / f.dur, 0, 1), k = x * x * (3 - 2 * x);
        const bloom = f.open ? k * (0.965 + 0.035 * Math.sin(t * 0.8 + n)) : 0.03 + 0.015 * Math.sin(t * 0.7);
        const L = f.L * (f.open ? lerp(0.3, 1, easeOut(x * 1.15)) : 1);
        f.bloom = f.open ? k : 1; f.fill = f.open ? (t > f.t0 - 0.35 ? 2 : -1) : (x <= 0 ? -1 : easeOut(x) * 1.03);
        const P = [lilyPath(bloom, false, 0.8), lilyPath(bloom, true, 0.78)], slim = f.open ? 1 : 0.8;
        for (let p = 0; p < 6; p++) {
          const inner = p % 2, base = (n * 6 + p) * PETAL_V, pts = [];
          let z = 0;
          for (let a = 0; a <= NS; a++) for (let b = 0; b <= NV; b++) {
            const l = lilyPoint(P[inner], a / NS, (b / NV) * 2 - 1, (p / 6) * TAU, inner, bloom, L, p + n * 2, f.open ? 1.34 : 1);
            l[0] *= slim; l[2] *= slim;
            const w = place(f.O, f.F, l); pts.push(w); z += w[2];
          }
          const at = (a, b) => pts[clamp(a, 0, NS) * (NV + 1) + clamp(b, 0, NV)];
          for (let a = 0, i = 0; a <= NS; a++) for (let b = 0; b <= NV; b++, i++) {
            const w = pts[i], N = norm(cross(sub(at(a + 1, b), at(a - 1, b)), sub(at(a, b + 1), at(a, b - 1)))), o = (base + i) * 9;
            D[o] = w[0]; D[o + 1] = w[1]; D[o + 2] = w[2]; D[o + 3] = a / NS; D[o + 4] = (b / NV) * 2 - 1;
            D[o + 5] = N[0]; D[o + 6] = N[1]; D[o + 7] = N[2]; D[o + 8] = p + n * 2.3;
          }
          this.order.push({ n, p: n * 6 + p, z: z / PETAL_V });
        }
        // Erkek organlar
        f.st = [st.n, 0];
        if (f.open && bloom > 0.45) for (let k2 = 0; k2 < 7; k2++) {
          const pistil = k2 === 6, phi = ((k2 + 0.5) / 6) * TAU, len = L * (pistil ? 0.8 : 0.64) * smooth(0.42, 0.95, bloom), line = [[0, 0, 0]];
          for (let i = 0; i < 9; i++) { const th = rad(pistil ? 5 + i * 2 : 8 + i * 4.6), q = line[i]; line.push([q[0] + Math.sin(th) * Math.cos(phi) * len / 9, q[1] + Math.cos(th) * len / 9, q[2] + Math.sin(th) * Math.sin(phi) * len / 9]); }
          const W = line.map((q) => { const w = place(f.O, f.F, q); w[2] += 0.02; return w; });
          st.add(W, () => 0.011, 3, 0, 0.01);
          const tip = W[9], d = place([0, 0, 0], f.F, [-Math.sin(phi) * 0.8, 0.5, Math.cos(phi) * 0.8]), h = pistil ? 0.016 : 0.045;
          st.add([-1, -0.5, 0, 0.5, 1].map((s) => tip.map((q, i) => q + d[i] * s * h)), (s) => 0.018 * Math.sqrt(Math.max(0.05, 1 - Math.pow(s * 2 - 1, 2))), 4, 0, 0.01);
        }
        f.st[1] = st.n - f.st[0];
      });
      this.order.sort((a, b) => a.z - b.z);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.petals.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, D);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.stamens.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.stamenData, 0, st.n * Ribbon.stride);
    }

    render(main, first) {
      const t = this.t, sh = this.sh, tilt = clamp(this.yaw, -1.2, 1.2);
      this._update(t);
      const roll = 0.1 * Math.sin(t * 0.42) * smooth(3, 6, t);
      // Dokunulan çiçeğe yaklaş ve tam karşısına geç
      const go = smooth(0, 0.8, this.out), turn = smooth(0, 0.62, this.out), F = this.focus || FLOWERS[0], A = norm(F.axis);
      const look = this._center(F).map((v) => v * turn);
      const yaw = lerp(roll + tilt * 0.45, -Math.atan2(A[0], A[2]), turn), pit = lerp(clamp(this.pitch, -0.4, 0.4), Math.atan2(A[1], Math.hypot(A[0], A[2])), turn);
      const dist = 4.65 * Math.pow(1.05 / 4.65, go);
      const vp = this.vp = mul(persp(rad(25), 0.15, 12), mul(trans(0, 0, -dist), mul(rotX(pit), mul(rotY(yaw), trans(-look[0], -look[1], -look[2])))));
      this.pulse = 0.3 * smooth(0.55, 0.8, this.out);
      bind(sh.low);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      this.smoke.use().f("uT", t).f("uPulse", this.pulse).f("uZoom", go); quad();
      gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const ribbon = (v, from, n) => {
        this.ribbon.use().m("uVP", vp).f("uT", t).f("uTilt", tilt).f("uPulse", this.pulse);
        gl.bindVertexArray(v); gl.drawArrays(gl.TRIANGLES, from, n);
      };
      ribbon(this.green.v, 0, this.green.n);
      for (const n of [2, 0, 1]) {
        const f = FLOWERS[n];
        if (f.fill < 0) continue;
        this.petal.use().m("uVP", vp).f("uT", t).f("uTilt", tilt).f("uO", ...f.O).f("uBloom", f.bloom).f("uFill", f.fill).f("uPulse", this.pulse).f("uBud", f.open ? 0 : 1).f("uZoom", go);
        gl.bindVertexArray(this.petals.v);
        for (const o of this.order) if (o.n === n) gl.drawElements(gl.TRIANGLES, this.pIdx, gl.UNSIGNED_SHORT, o.p * this.pIdx * 2);
        if (f.st[1]) ribbon(this.stamens.v, f.st[0], f.st[1]);
      }
      bind(main);
      gl.blendFunc(gl.ONE, first ? gl.ZERO : gl.ONE);
      this.post.use().tex("uC", 0, sh.low.colors[0]).f("uGrid", GX, GY).f("uOut", smooth(0.62, 1, this.out)); quad();
      gl.blendFunc(gl.ONE, gl.ONE);
      this.star.use().f("uT", t).f("uCol", 1, 0.86, 0.93).m("uMVP", vp).f("uFade", smooth(3.2, 5, t) * (1 - smooth(0.5, 0.85, this.out)));
      gl.bindVertexArray(this.sOn.v); gl.drawArrays(gl.POINTS, 0, this.sOn.n);
      gl.bindVertexArray(this.sAmb.v); gl.drawArrays(gl.POINTS, 0, this.sAmb.n);
    }
  }

  // Kameraya dönük şerit (sap, yaprak, ot, erkek organ)
  class Ribbon {
    constructor(buf) { this.v = buf || []; this.n = 0; }
    add(line, width, kind, t0, dur) {
      const N = line.length - 1, at = (i, v) => {
        const s = i / N, p = line[i], d = norm(sub(line[Math.min(N, i + 1)], line[Math.max(0, i - 1)]));
        const row = [p[0], p[1], p[2], d[0], d[1], d[2], v, s, width(s), kind, t0, dur];
        const o = this.n * Ribbon.stride;
        if (o + Ribbon.stride > this.v.length && this.v instanceof Float32Array) return;
        for (let k = 0; k < Ribbon.stride; k++) this.v[o + k] = row[k];
        this.n++;
      };
      for (let i = 0; i < N; i++) { at(i, -1); at(i, 1); at(i + 1, -1); at(i, 1); at(i + 1, 1); at(i + 1, -1); }
    }
  }
  Ribbon.stride = 12;
  Ribbon.layout = [[0, 3], [1, 3], [2, 4], [3, 2]];

  // =========================================================================
  // SAHNE 4 — POLAT ♥ GÖKSU
  // =========================================================================
  class NameScene {
    constructor(shared) {
      this.id = "isimler";
      this.label = "Kelimeler toplanıyor...";
      this.readyLabel = METIN.isimler.join(" ♥ ");
      this.hint = METIN.sonMesaj;
      this.readyAt = 5;
      this.bloom = 0.5;
      this.swing = true;
      this.last = true;
      this.atlas = shared.atlas;
      this._letters();
      this.heart = heartField(this.atlas, { row: 0.088, h: 0.155, dh: 0.03, seed: 7 }).vao;
      this.words = wordProgram();
      this.star = starProgram();
      // Harflerin gövdesi: hafif dolgu + ince ışıklı kenar, isim uzaktan da okunsun
      this.body = program(`uniform mat4 uMVP; out vec2 vUv; void main(){ vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1); vUv=vec2(p.x,1.-p.y);
          gl_Position=uMVP*vec4((p-.5)*${NAME_SPAN.toFixed(1)},-.02,1.); }`, `
        in vec2 vUv; uniform sampler2D uMask; uniform float uK,uPulse; out vec4 o;
        void main(){ float m=smoothstep(.35,.65,texture(uMask,vUv).a), s=textureLod(uMask,vUv,3.2).a, rim=m*smoothstep(.98,.62,s);
          o=vec4((vec3(.30,.09,.20)*m*.75+vec3(1.,.66,.86)*rim*.55)*uK*(1.+uPulse),1.); }`);
      this.reset();
    }

    _letters() {
      // İsimleri maskeye çiz: büyük harf yüksekliği ve genişliği kareye oturacak şekilde ölçekle
      const N = 1024, cv = document.createElement("canvas"), U = N / NAME_SPAN;
      cv.width = cv.height = N;
      const c = cv.getContext("2d", { willReadFrequently: true });
      c.font = '900 200px "Arial Black", "Segoe UI Black", "Roboto Black", "Helvetica Neue", Arial, sans-serif';
      c.fillStyle = "#fff"; c.textAlign = "left"; c.textBaseline = "alphabetic";
      const cap = c.measureText("E").actualBoundingBoxAscent, sy = (0.56 * U) / cap;
      const ink = METIN.isimler.map((w) => { const m = c.measureText(w); return [m.actualBoundingBoxLeft, m.actualBoundingBoxLeft + m.actualBoundingBoxRight]; });
      const sx = Math.min(sy * 1.1, ...ink.map((m) => (2.1 * U) / m[1]));
      METIN.isimler.forEach((w, i) => {
        const base = N / 2 - (i ? -0.98 : 0.44) * U;
        c.setTransform(sx, 0, 0, sy, N / 2 - (ink[i][1] / 2) * sx, base);
        c.fillText(w, ink[i][0], 0);
      });
      const px = c.getImageData(0, 0, N, N).data, on = (x, y) => px[(y * N + x) * 4 + 3] > 127;
      this.mask = canvasTexture(cv, true);

      // Her satırda harf aralıklarını bul, içlerini kelimelerle doldur (3 katman derinlik)
      const R = rng(41), out = [], pts = [];
      for (const [z, dim, row, h0] of [[0.05, 1, 0.036, 0.056], [-0.03, 0.5, 0.043, 0.064], [-0.1, 0.3, 0.05, 0.07]]) {
        for (let y = 1.16 - R() * 0.02; y > -1.16; y -= row) {
          const py = Math.round(N / 2 - y * U);
          if (py < 0 || py >= N) continue;
          for (let x = 0; x < N; x++) {
            if (!on(x, py)) continue;
            let e = x; while (e < N && on(e, py)) e++;
            const xl = (x - N / 2) / U, xr = (e - N / 2) / U;
            for (let s = xl - R() * 0.03; s < xr - 0.012;) {
              const h = h0 + R() * 0.008, w = this.atlas.pick(R, h, Math.max(0.12, (xr - s) * 1.25)), wd = h * w.asp;
              out.push(s + wd * 0.5, y, z, 0, 0, dim, ...w.uv, wd, h, R(), R(), R(), R());
              if (z > 0) pts.push([clamp(s + wd * 0.5, xl, xr), y]);
              s += wd * 0.93;
            }
            x = e;
          }
        }
      }
      this.field = wordVao(out);

      const on2 = [], amb = [];
      for (let k = 0; k < 90; k++) { const p = pts[Math.floor(R() * pts.length)]; on2.push(p[0], p[1], 0.09, 34 + R() * 46, R() * TAU, 0.7 + R() * 1.4, 18 + R() * 14); }
      for (let k = 0; k < 90; k++) amb.push((R() - 0.5) * 2.7, (R() - 0.5) * 2.7, -0.5 - R() * 0.6, 26 + R() * 50, R() * TAU, 0.5 + R(), 6 + R() * 7);
      this.sOn = vao(new Float32Array(on2), [[0, 3], [1, 4]]);
      this.sAmb = vao(new Float32Array(amb), [[0, 3], [1, 4]]);
    }

    reset() { this.t = 0; this.yaw = 0; this.pitch = 0; this.zoom = 0; this.out = 0; this.pulse = 0; }
    hit() { return true; }

    render(main) {
      const t = this.t, vp = mul(persp(rad(26), 0.5, 20), trans(0, 0, -5.35)), calm = smooth(2.5, 5, t);
      const yaw = 0.2 * Math.sin(t * 0.55) * calm + clamp(this.yaw, -1.1, 1.1), pit = 0.05 * Math.sin(t * 0.4) * calm + clamp(this.pitch, -0.6, 0.6);
      const M = mul(vp, mul(rotX(pit), rotY(yaw)));
      bind(main);
      gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE);
      this.body.use().m("uMVP", M).f("uK", smooth(2.2, 3.8, t)).f("uPulse", this.pulse).tex("uMask", 0, this.mask);
      gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      gl.blendEquation(gl.MAX);
      this.words.use().m("uVP", vp).f("uT", t).f("uPitch", pit).f("uOut", 0).f("uPulse", this.pulse).tex("uTex", 0, this.atlas.tex).tex("uMask", 1, this.mask)
        .f("uYaw", yaw).f("uBeat", 1).f("uScale", 1).f("uFlat", 1).f("uOff", 0, 0, 0);
      gl.bindVertexArray(this.field.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.field.n);
      this.words.f("uYaw", 0.5 * Math.sin(t * 0.7) * calm + this.yaw).f("uBeat", 1 + (heartBeat(t) - 1) * 2).f("uScale", 0.37).f("uFlat", 0).f("uOff", 0, 0.02, 0);
      gl.bindVertexArray(this.heart.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.heart.n);

      gl.blendEquation(gl.FUNC_ADD);
      this.star.use().f("uT", t).f("uCol", 1, 0.72, 0.86).m("uMVP", vp).f("uFade", smooth(0.1, 1.4, t));
      gl.bindVertexArray(this.sAmb.v); gl.drawArrays(gl.POINTS, 0, this.sAmb.n);
      this.star.m("uMVP", M).f("uFade", smooth(2.6, 4, t));
      gl.bindVertexArray(this.sOn.v); gl.drawArrays(gl.POINTS, 0, this.sOn.n);
    }
  }

  // =========================================================================
  // SAHNE 4 — MEKTUP VE HAVAİ FİŞEK
  // =========================================================================
  const LG = [150, 100];                          // mektubun karakter ızgarası (hücre 8x12 px)
  const ENV = { w: 0.66, h: 0.41, y: -0.2 };      // zarf: yarı en, yarı boy, merkez (-1..1)
  const PAPER_W = 0.8, PAPER_H = 0.84;            // okunurken kâğıdın yarı eni ve en büyük yarı boyu
  const LT = { seal: 2.5, open: 3.0, rise: 3.9, front: 5.1, write: 5.9 };
  const RAMP = "-=<|!7jlt1?iruJnLCvxzUYXOQ0Zmwqdbkh8%B&M#W@$";

  // Havai fişekler: kalkış, patlama anı, çıkış x, patlama noktası, yarıçap, renkler
  const SHELLS = [
    { t0: 0.35, t1: 1.25, from: 0, at: [0, 0.52], r: 0.44, n: 300, col: [[1, 0.80, 0.36], [1, 0.52, 0.66], [1, 0.93, 0.72]] },
    { t0: 1.05, t1: 1.85, from: -0.16, at: [-0.55, 0.40], r: 0.32, n: 190, col: [[1, 0.36, 0.60], [1, 0.70, 0.84]] },
    { t0: 1.3, t1: 2.15, from: 0.16, at: [0.55, 0.46], r: 0.32, n: 190, col: [[0.36, 0.66, 1], [0.76, 0.88, 1]] },
    { t0: 1.95, t1: 2.8, from: 0, at: [0, 0.12], r: 0.60, n: 330, heart: true, col: [[1, 0.24, 0.44], [1, 0.46, 0.64], [1, 0.76, 0.84]] },
  ];

  class LetterScene {
    constructor() {
      this.id = "mektup";
      this.label = "Sana bir mektup var...";
      this.readyLabel = "Sana bir mektup var ♥";
      this.hint = METIN.ipucuMektup;
      this.bloom = 0.42;
      this.outBloom = 0.5;
      this.outTime = 5.8;
      this.nextAt = 0.57;
      this._layout();
      this._ramp();
      this._sparks();
      this.star = starProgram();
      const R = rng(77), amb = [];
      for (let k = 0; k < 70; k++) amb.push(R() * 2 - 1, R() * 2 - 1, 0, 14 + R() * 26, R() * TAU, 0.4 + R(), 4 + R() * 6);
      this.amb = vao(new Float32Array(amb), [[0, 3], [1, 4]]);

      this.paper = program(VS_QUAD, HASH + `
        in vec2 vUv; out vec4 o;
        uniform sampler2D uRamp,uText; uniform vec2 uG; uniform vec4 uP,uW,uHeart;
        uniform float uE,uBuild,uFlap,uSeal,uEnv,uFree,uGone,uShow,uT; uniform vec3 uFlash;
        const vec2 EH=vec2(${ENV.w},${ENV.h});
        const vec3 GOLD=vec3(.96,.82,.42);
        float heart(vec2 p){ p.y+=.12; float a=dot(p,p)-1.; return a*a*a-p.x*p.x*p.y*p.y*p.y; }
        void main(){
          vec2 g=vUv*uG, ce=floor(g), f=fract(g), cu=uG*.5, P=(ce+.5)/uG*2.-1., X=vUv*2.-1.;
          float h=hash(ce+.5), h2=hash(ce*1.31+7.7), h3=hash(ce*.73+3.1);
          vec3 C=vec3(0.); float L=-1.; int who=0;
          vec2 e=(P-vec2(0.,uE))/EH; float u=abs(e.x), v=-e.y, cv=EH.y*cu.y;
          bool env=h3<uEnv;
          if(env){
            if(u<1.&&abs(v)<1.){ L=.12; C=vec3(.30,.05,.13); }
            float vf=-1.+1.25*uFlap*(1.-u);
            if(uFlap<0.&&u<1.&&v<-1.&&v>=vf-.5/cv){ L=.40; C=vec3(.56,.23,.32); if((v-vf)*cv<.8||(1.-u)*EH.x*cu.x<1.5){ L=.93; C=GOLD; } }
          }
          vec2 q=(P-uP.xy)/uP.zw;
          if(uP.z>0.&&max(abs(q.x),abs(q.y))<1.&&(uFree>.5||v<1.)){
            who=2; L=.09*h2; C=vec3(.60,.57,.50);
            if((1.-abs(q.x))*uP.z*cu.x<2.||(1.-abs(q.y))*uP.w*cu.y<1.){ L=.80+.2*h2; C=GOLD; }
            float hp=heart((P-uHeart.xy)/uHeart.z); if(hp<.6&&h<uHeart.w){ L=.97; C=vec3(1.,.80,.87)*1.25; who=3; }
          }
          if(env&&u<1.&&abs(v)<1.){
            if(v>-u){
              who=1; L=v>u?.50:.30; C=v>u?vec3(.80,.72,.54):vec3(.60,.50,.33);
              if((v+u)*cv<1.05||(v>0.&&abs(v-u)*cv<.62)){ L=.93; C=GOLD; }
            }
            float vf=-1.+1.25*uFlap*(1.-u);
            if(uFlap>0.&&v<vf){ who=1; L=.60; C=vec3(.90,.84,.68)*(.55+.45*uFlap); if((vf-v)*cv<1.05||(v+1.)*cv<1.){ L=.93; C=GOLD; } }
            if(who==1&&((1.-u)*EH.x*cu.x<2.||(1.-v)*cv<1.)){ L=.93; C=GOLD; }
            vec2 s=P-vec2(0.,uE-.25*EH.y); float d=length(s);
            if(d<.095&&h2<uSeal){ who=1; L=.72; C=vec3(.80,.13,.19); if(heart(s/(.046*(1.+.10*pow(.5+.5*sin(uT*5.),4.))))<0.){ L=.95; C=vec3(1.,.84,.88); } }
          }
          if(L<0.||h>uBuild) discard;
          float k=uGone*1.45-h*.8-(.5-q.y*.5)*.45; if(uGone>0.&&k>.12) discard;

          if(who!=2) L+=(h2-.5)*.13;
          C*=.84+.32*h3;
          float i=clamp(floor(L*${RAMP.length}.),0.,${RAMP.length - 1}.), ink=texture(uRamp,vec2((i+f.x)/64.,1.-f.y)).a;
          float glim=pow(.5+.5*sin((P.x+P.y*.6)*5.-uT*1.5),14.)*.45;
          vec3 c=C*(.085+(1.02+glim)*ink)*(who==2&&L<.2?.78:1.);
          if(who==3){ // kalbin kenarı hücreye değil piksele göre kesilir, çentiği belli olsun
            float hm=smoothstep(.03,-.05,heart((X-uHeart.xy)/uHeart.z)); c=mix(vec3(.05,.047,.042),vec3(1.,.62,.74)*(.42+.75*ink),hm); }
          if(who>=2){
            vec2 tq=(X-uP.xy)/uP.zw, tv=vec2(tq.x*.5+.5,.5-tq.y*.5);
            float on=tv.y<uW.x?1.:tv.y<uW.y?smoothstep(uW.z,uW.z-.035,tv.x):0.; on*=uShow;
            if(max(abs(tq.x),abs(tq.y))<1.){
              if(who==2) c*=1.-.80*min(1.,textureLod(uText,tv,4.6).a*1.8)*on;
              vec4 tx=texture(uText,tv); c=mix(c,tx.rgb,tx.a*on);
            }
            if(uShow>0.&&uW.w>0.){ vec2 pn=vec2(tv.x-uW.z,(tv.y-mix(uW.x,uW.y,.55))*uP.w/uP.z); c+=vec3(1.,.72,.84)*exp(-dot(pn,pn)*2600.)*uW.w*1.3; }
          }
          c+=C*uFlash*(.10+.75*ink);
          c=mix(c,vec3(1.,.86,.80)*(.25+ink),smoothstep(.10,0.,uBuild-h)*step(uBuild,1.)*.8);
          if(uGone>0.) c=mix(c,vec3(1.,.74,.84)*(.3+ink),smoothstep(-.16,.10,k));
          o=vec4(c,1.); }`);

      // Kıvılcımlar: mührün kırıkları ve havai fişekler (hepsi denklemle hareket eder)
      this.spark = program(`
        layout(location=0) in vec4 aO; layout(location=1) in vec3 aC; layout(location=2) in vec4 aT; layout(location=3) in vec4 aK;
        uniform float uT; out vec3 vC; out float vA,vG;
        void main(){
          float age=uT-aT.x-aT.w, k=age/aT.y, lag=aT.w*aK.w;
          vA=0.; vG=0.; vC=aC; gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=0.;
          bool rocket=aK.z>1.5; if(age<0.||k>=1.||(rocket&&age>aT.y*.4)) return;
          vec2 p=aO.xy+aO.zw*(1.-exp(-aK.x*age))/aK.x-vec2(0.,aK.y*age*age*.5);
          float tw=.72+.28*sin(age*31.+aT.x*90.+aO.z*70.);
          vA=pow(1.-k,1.15)*(1.-.86*lag)*mix(1.,tw,smoothstep(.25,.6,k));
          vA*=rocket?1.25:mix(.10,1.,smoothstep(.0,.42,age)); // patlamanın ilk anı beyaza boğulmasın
          vC=mix(vec3(1.,.97,.90),aC,smoothstep(.0,.22,k+lag*.2)); vG=min(aK.z,1.)*step(lag,.001);
          gl_Position=vec4(p,0.,1.); gl_PointSize=aT.z*(1.-.62*lag)*(1.-.35*k); }`, `
        in vec3 vC; in float vA,vG; out vec4 o;
        void main(){ vec2 p=gl_PointCoord*2.-1.; float r=length(p), a;
          if(vG>.5){ float s=min(abs(p.y),min(abs(dot(p,vec2(.866,.5))),abs(dot(p,vec2(.866,-.5))))); a=smoothstep(.26,.08,s)*smoothstep(1.,.75,r)+exp(-r*r*9.)*.6; }
          else a=exp(-r*r*3.4);
          o=vec4(vC*a*vA,0.); }`);

      this.glow = program(VS_QUAD, `in vec2 vUv; uniform vec2 uAt; uniform vec3 uCol; uniform float uR; out vec4 o;
        void main(){ vec2 d=vUv*2.-1.-uAt; o=vec4(uCol*exp(-dot(d,d)/(uR*uR)),0.); }`);
      this.reset();
    }

    // Mesajı kâğıda yerleştir: satırlara böl, sığana kadar harfleri küçült, yazılma sırasını çıkar
    _layout() {
      const W = 1280, U = W / (2 * PAPER_W), padX = 120, padY = 96, foot = 176, maxH = Math.round(2 * PAPER_H * U);
      const cv = document.createElement("canvas"), c = cv.getContext("2d");
      const face = (px) => `italic 600 ${px}px "Palatino Linotype", Palatino, "Book Antiqua", Georgia, "Noto Serif", serif`;
      const raw = String(METIN.mektup || "").trim().split("\n").map((l) => l.trim());
      let px = 80, lines, h;
      for (; ; px -= 2) {
        c.font = face(px); lines = [];
        for (const l of raw) {
          if (!l) { lines.push(""); continue; }
          let cur = "";
          for (const w of l.split(/\s+/)) {
            const n = cur ? cur + " " + w : w;
            if (cur && c.measureText(n).width > W - 2 * padX) { lines.push(cur); cur = w; } else cur = n;
          }
          lines.push(cur);
        }
        h = lines.reduce((a, l) => a + (l ? 1.42 : 0.75) * px, 0);
        const wide = Math.max(...lines.map((l) => c.measureText(l).width));
        if ((h + 2 * padY + foot <= maxH && wide <= W - 2 * padX) || px <= 24) break;
      }
      const H = Math.min(maxH, Math.max(900, Math.ceil(h + 2 * padY + foot)));
      cv.width = W; cv.height = H;
      c.font = face(px); c.textBaseline = "middle";
      let y = Math.max(padY, (H - foot - h) / 2), t = 0;
      this.rows = [];
      lines.forEach((l, i) => {
        const lh = (l ? 1.42 : 0.75) * px;
        if (l) {
          const w = c.measureText(l).width, first = i === 0 && lines.length > 1 && /[,:]$/.test(l), sign = /^[—–-]/.test(l);
          const x = first ? padX : sign ? W - padX - w : (W - w) / 2;
          c.fillStyle = "#fff3f1";
          c.shadowColor = "rgba(255,140,176,0.85)"; c.shadowBlur = px * 0.32; c.fillText(l, x, y + lh / 2);
          c.shadowBlur = 0; c.fillText(l, x, y + lh / 2);
          const d = Math.max(0.3, l.length * 0.05);
          this.rows.push({ y0: y / H, y1: (y + lh) / H, x0: x / W - 0.02, x1: (x + w) / W + 0.05, t, d });
          t += d + 0.12;
        }
        y += lh;
      });
      // Çok uzun mesajda yazılma süresi 11 saniyeyi geçmesin
      const k = Math.min(1, 11 / Math.max(t, 0.01));
      this.rows.forEach((r) => { r.t *= k; r.d *= k; });
      this.writeEnd = LT.write + t * k;
      this.readyAt = this.writeEnd + 0.9;
      this.half = (H / W) * PAPER_W;
      this.heartY = 1 - 2 * ((H - foot * 0.72) / H);   // kâğıt içinde kalbin yeri (-1..1)
      this.text = canvasTexture(cv, true);
    }

    _ramp() {
      const cw = 16, ch = 24, cv = document.createElement("canvas");
      cv.width = 64 * cw; cv.height = ch;
      const c = cv.getContext("2d");
      c.font = 'bold 22px Consolas, "Courier New", monospace'; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#fff";
      Array.from(RAMP).forEach((x, i) => c.fillText(x, (i + 0.5) * cw, ch * 0.54, cw));
      this.ramp = canvasTexture(cv, false);
    }

    _sparks() {
      const R = rng(2024), out = [];
      const add = (o, v, col, t0, life, size, lag, drag, grav, glyph, inv) => out.push(o[0], o[1], v[0], v[1], ...col, t0, life, size, lag, drag, grav, glyph, inv);
      const sealY = ENV.y - 0.25 * ENV.h;
      for (let k = 0; k < 170; k++) {
        const a = R() * TAU, r = 0.095 * Math.sqrt(R()), v = 0.1 + R() * 0.4;
        add([Math.cos(a) * r, sealY + Math.sin(a) * r], [Math.cos(a) * v, Math.sin(a) * v + 0.12], R() < 0.6 ? [1, 0.26, 0.34] : [1, 0.84, 0.72], LT.seal + R() * 0.25, 0.8 + R() * 0.9, 5 + R() * 8, 0, 2.2, 0.75, R() < 0.35 ? 1 : 0, 1);
      }
      this.seal = vao(new Float32Array(out), [[0, 4], [1, 3], [2, 4], [3, 4]]);
      out.length = 0;
      const heart = (a) => [(16 * Math.pow(Math.sin(a), 3)) / 17, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a) + 2) / 17];
      for (const s of SHELLS) {
        // Mektubun arkasından yükselen roket
        const T = s.t1 - s.t0, k = 1.5, y0 = -0.4, g = (d) => (d * k) / (1 - Math.exp(-k * T));
        const v = [g(s.at[0] - s.from), g(s.at[1] - y0)];
        for (let j = 0; j < 90; j++) {
          const lag = (j / 90) * 0.34, w = j ? 0.03 : 0;
          add([s.from + (R() - 0.5) * w, y0], [v[0] + (R() - 0.5) * w, v[1]], [1, 0.78, 0.46], s.t0, T * 2.5, j ? 13 : 30, lag, k, 0, 2, 1 / 0.34);
        }
        for (let i = 0; i < s.n; i++) {
          let d, sp, life = 1.5 + R() * 0.9;
          if (s.heart) { const h = heart((i / s.n) * TAU * 3), q = [1, 0.96, 0.62][i % 3] * (0.985 + R() * 0.03); d = [h[0] * q, h[1] * q]; sp = s.r; life = 2.1 + R() * 0.5; }
          else { const z = R() * 2 - 1, a = R() * TAU, q = Math.sqrt(1 - z * z); d = [Math.cos(a) * q, Math.sin(a) * q]; sp = s.r * (0.86 + R() * 0.2); }
          const drag = 2.4, col = s.col[Math.floor(R() * s.col.length)], size = 15 + R() * 9, n = s.heart ? 7 : 11;
          for (let j = 0; j < n; j++) add(s.at, [d[0] * sp * drag, d[1] * sp * drag], col, s.t1, life, size, j * 0.026, drag, s.heart ? 0.05 : 0.17, 1, 1 / (n * 0.026));
        }
      }
      this.works = vao(new Float32Array(out), [[0, 4], [1, 3], [2, 4], [3, 4]]);
    }

    reset() { this.t = 0; this.yaw = 0; this.pitch = 0; this.zoom = 0; this.out = 0; }
    hit() { return true; }

    render(main) {
      const t = this.t, s = this.out * this.outTime, H = this.half, in0 = 0.52 / PAPER_W;
      const ease = (a, b) => smooth(a, b, t);

      // Kâğıt: zarftan yükselir -> öne gelip büyür -> tıklanınca aşağı çekilip göğe yer açar
      const up = ease(LT.rise, LT.front), near = ease(LT.front, LT.front + 1.1), low = smooth(0, 0.95, s);
      const top = lerp(ENV.y - 0.05, Math.min(0.7, ENV.y - 0.12 + 2 * H * in0), up);
      const bob = 0.007 * Math.sin(t * 1.3), k = lerp(lerp(in0, 1, near), 0.6, low);
      const cy = lerp(lerp(top - H * in0, 0.05, near), -0.93 + H * 0.6, low) + bob * near;
      const P = up > 0 ? [0, cy, PAPER_W * k, H * k] : [0, 0, 0, 0];

      // Yazının ilerleyişi
      const wt = t - LT.write, row = this.rows.find((r) => wt < r.t + r.d) || null;
      const W = row ? [row.y0, row.y1, lerp(row.x0, row.x1 + 0.03, clamp((wt - row.t) / row.d, 0, 1)), wt > row.t ? 1 : 0] : [2, 2, 2, 0];
      const beat = 1 + (heartBeat(t) - 1) * 2.4, flash = [0, 0, 0];

      bind(main);
      gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE);
      this.star.use().f("uT", t).f("uCol", 1, 0.86, 0.74).m("uMVP", trans(0, 0, 0)).f("uFade", 0.7 * ease(0.2, 1.5) * (1 - smooth(4.2, 5.4, s)));
      gl.bindVertexArray(this.amb.v); gl.drawArrays(gl.POINTS, 0, this.amb.n);
      if (s > 0) {
        for (const w of SHELLS) {
          const a = s - w.t1; if (a < 0) continue;
          const e = Math.exp(-a * 3.2) * smooth(0, 0.05, a), c = w.col[0];
          for (let i = 0; i < 3; i++) flash[i] += c[i] * e;
          this.glow.use().f("uAt", ...w.at).f("uR", w.r * 1.15).f("uCol", c[0] * e * 0.42, c[1] * e * 0.42, c[2] * e * 0.42); quad();
        }
        this.spark.use().f("uT", s);
        gl.bindVertexArray(this.works.v); gl.drawArrays(gl.POINTS, 0, this.works.n);
      }

      // Mektup opaktır: havai fişekler arkasında kalır
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (s < 3.7) {
        this.paper.use().tex("uRamp", 0, this.ramp).tex("uText", 1, this.text).f("uG", ...LG).f("uT", t)
          .f("uE", ENV.y + 0.006 * Math.sin(t * 1.7) - 0.3 * near * near).f("uBuild", ease(0.1, 1.7) * 1.12).f("uFlap", Math.cos(Math.PI * ease(LT.open, LT.open + 0.95)))
          .f("uSeal", 1 - ease(LT.seal, LT.seal + 0.4)).f("uEnv", 1.01 - 1.02 * ease(LT.front + 0.05, LT.front + 0.95)).f("uFree", t > LT.front ? 1 : 0)
          .f("uP", ...P).f("uW", ...W).f("uShow", wt > 0 ? 1 : 0).f("uHeart", 0, cy + this.heartY * H * k, 0.078 * k * beat, ease(this.writeEnd - 0.1, this.writeEnd + 0.5))
          .f("uGone", smooth(2.45, 3.7, s)).f("uFlash", ...flash);
        quad();
      }
      if (t > LT.seal && t < LT.seal + 2.4) {
        gl.blendFunc(gl.ONE, gl.ONE);
        this.spark.use().f("uT", t);
        gl.bindVertexArray(this.seal.v); gl.drawArrays(gl.POINTS, 0, this.seal.n);
      }
    }
  }

  // =========================================================================
  // YÖNETİCİ — sahne geçişleri, girdiler, ışıma
  // =========================================================================
  const ORDER = ["buket", "kalp", "zambak", "mektup", "isimler"];

  class LoveScenes {
    constructor(app, canvas, hintEl) {
      this.app = app; this.canvas = canvas; this.hintEl = hintEl;
      this.active = false; this.index = 0; this.leaving = -1; this.vel = 0; this.lastTs = null;
      canvas.width = canvas.height = SIZE;
      this._init();
      this._bind();
      canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.lost = true; });
      canvas.addEventListener("webglcontextrestored", () => {
        const keep = this.scenes.map((s) => s.t);
        this._init(); this.scenes.forEach((s, i) => (s.t = keep[i])); this.lost = false;
      });
    }

    _init() {
      gl = this.canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false, powerPreference: "high-performance" });
      if (!gl) throw new Error("WebGL2 desteklenmiyor");
      const rgba = (w, h, f) => texture(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, f);
      const low = target(GX * 2, GY * 2, [rgba(GX * 2, GY * 2, gl.LINEAR), rgba(GX * 2, GY * 2, gl.NEAREST)],
        texture(GX * 2, GY * 2, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST));
      this.shared = { low, atlas: wordAtlas() };
      this.main = target(SIZE, SIZE, [rgba(SIZE, SIZE, gl.LINEAR)]);
      this.b1 = target(300, 300, [rgba(300, 300, gl.LINEAR)]);
      this.b2 = target(300, 300, [rgba(300, 300, gl.LINEAR)]);
      this.blur = program(VS_QUAD, `in vec2 vUv; uniform sampler2D uC; uniform vec2 uD; uniform float uTh; out vec4 o;
        void main(){ vec3 c=vec3(0.); float w=0.; for(int i=-8;i<=8;i++){ float g=exp(-float(i*i)/22.); c+=max(texture(uC,vUv+uD*float(i)).rgb-uTh,0.)*g; w+=g; } o=vec4(c/w,1.); }`);
      this.final = program(VS_QUAD, `in vec2 vUv; uniform sampler2D uC,uB; uniform float uK,uSolid; out vec4 o;
        void main(){ vec4 m=texture(uC,vUv); o=vec4(m.rgb+texture(uB,vUv).rgb*uK,max(m.a,uSolid)); }`);
      this.scenes = [new BouquetScene(this.shared), new HeartScene(this.shared), new LilyScene(this.shared), new LetterScene(this.shared), new NameScene(this.shared)];
      for (const s of this.scenes) { s.outTime = s.outTime || 1.45; s.nextAt = s.nextAt || 0.3; }
      // Gölgelendiricileri önceden ısıt: ilk geçişte takılma olmasın
      for (const s of this.scenes) { s.t = 0.5; s.render(this.main, true); s.reset(); }
    }

    // flyIn: kelebek önce ilk sahnenin üstünde uçar (tuval o sırada saydamdır)
    start(id, flyIn) {
      this.index = Math.max(0, ORDER.indexOf(id)); this.leaving = -1; this.vel = 0;
      this.scenes.forEach((s) => s.reset());
      this.active = true; this.lastTs = null; this.fade = 0;
      if (flyIn) { this.scenes[0].t = -T_PRE; this.fade = 1; this.canvas.style.opacity = 1; }
      this.canvas.classList.add("on");
      this._ui();
      if (!this.running) { this.running = true; requestAnimationFrame((ts) => this._loop(ts)); }
    }

    stop() {
      this.active = false;
      this.canvas.classList.remove("on");
      this.canvas.style.opacity = 0;
      this.hintEl.classList.remove("on");
      this.app.suspended = false; this.app.externalLabel = null;
    }

    next(at) {
      const s = this.scenes[this.index];
      if (this.leaving >= 0) return;
      if (s.last) { s.pulse = 1; return; }
      if (s.onLeave) s.onLeave(at);
      this.leaving = this.index; this.index++; this.vel = 0;
      this.scenes[this.index].reset();
      this._ui();
    }

    _ui() {
      const s = this.scenes[this.index], ready = s.t >= s.readyAt;
      const label = ready ? s.readyLabel : s.label;
      if (this.app.externalLabel !== label) { this.app.externalLabel = label; this.app._updateUI(); }
      if (ready && this.hintEl.textContent !== s.hint) this.hintEl.textContent = s.hint;
      this.hintEl.classList.toggle("on", ready && !!s.hint && this.leaving < 0);
      this.hintEl.classList.toggle("final", !!s.last);
    }

    _loop(ts) {
      if (!this.active) { this.running = false; return; }
      requestAnimationFrame((x) => this._loop(x));
      const dt = this.lastTs === null ? 0 : Math.min(0.05, (ts - this.lastTs) / 1000);
      this.lastTs = ts;
      if (this.lost) return;
      if (!this.app.paused) this.step(dt);
      this.draw();
    }

    step(dt) {
      this.fade = Math.min(1, this.fade + dt / 1.3);
      this.canvas.style.opacity = this.fade;
      const over = this.app.state === "done"; // ilk sahne tamamen silindi mi?
      this.app.suspended = this.fade >= 1 && over; // artık görünmüyor, çizmeyi bırak
      const s = this.scenes[this.index];
      if (this.leaving >= 0) {
        const p = this.scenes[this.leaving];
        p.t += dt; p.out += dt / p.outTime;
        if (p.out >= 1) this.leaving = -1;
        if (p.out > p.nextAt || this.leaving < 0) s.t += dt;
      } else s.t += dt;
      if (s.last && s.pulse) s.pulse = Math.max(0, s.pulse - dt * 0.9);
      if (!this.drag) { s.yaw += this.vel * dt; this.vel *= Math.exp(-dt * 2.6); s.pitch *= Math.exp(-dt * 0.9); if (s.swing) s.yaw *= Math.exp(-dt * 0.9); }
      const bt = this.scenes[0].t;
      if (this.index > 0 || bt >= T_SONG) this.app.playTrack(1); // buket beliriyor: yeni şarkı
      else if (bt >= T_HUSH && this.app.track === 0) this.app.hush();
      this._ui();
    }

    draw() {
      const s = this.scenes[this.index], p = this.leaving >= 0 ? this.scenes[this.leaving] : null;
      bind(this.main); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]);
      if (p) p.render(this.main, true);
      if (!p || p.out > p.nextAt) s.render(this.main, !p);
      gl.disable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD);
      const k = p ? lerp(p.outBloom || p.bloom + 0.35, s.bloom, clamp(p.out, 0, 1)) : s.bloom;
      bind(this.b1); this.blur.use().tex("uC", 0, this.main.tex).f("uD", 1 / 300, 0).f("uTh", 0.06); quad();
      bind(this.b2); this.blur.tex("uC", 0, this.b1.tex).f("uD", 0, 1 / 300).f("uTh", 0); quad();
      bind(null); this.final.use().tex("uC", 0, this.main.tex).tex("uB", 1, this.b2.tex).f("uK", k).f("uSolid", this.app.state === "done" ? 1 : 0); quad();
    }

    _bind() {
      const c = this.canvas, pts = new Map();
      const at = (e) => { const r = c.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };
      const spread = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
      const cur = () => this.scenes[this.index];
      const clickable = (p) => this.leaving < 0 && cur().t >= cur().readyAt && cur().hit(p);
      const zoom = (d) => { const s = cur(); if (!s.zoomable) return; s.userZoom = true; s.zoom = clamp(s.zoom + d, 0, 1); };
      let moved = 0, pinch = 0, multi = false;
      c.addEventListener("pointerdown", (e) => {
        this.app._ensureAudio();
        c.setPointerCapture(e.pointerId);
        pts.set(e.pointerId, at(e));
        if (pts.size === 1) { moved = 0; multi = false; this.drag = true; this.vel = 0; }
        else { multi = true; pinch = spread(); }
      });
      c.addEventListener("pointermove", (e) => {
        const p = at(e), o = pts.get(e.pointerId);
        if (!o) { c.style.cursor = clickable(p) ? "pointer" : "grab"; return; }
        pts.set(e.pointerId, p);
        if (pts.size > 1) { const d = spread(); zoom((d - pinch) * 2); pinch = d; return; }
        const dx = p.x - o.x, dy = p.y - o.y, s = cur();
        moved += Math.hypot(dx, dy);
        s.yaw += dx * 4.2; s.pitch = clamp(s.pitch + dy * 2, -0.7, 0.9);
        this.vel = clamp(lerp(this.vel, dx * 4.2 * 60, 0.25), -2.5, 2.5);
        c.style.cursor = "grabbing";
      });
      const up = (e) => {
        if (!pts.delete(e.pointerId)) return;
        if (pts.size) return;
        this.app._ensureAudio(); // telefonlar sesi parmak kalkınca açtırır
        this.drag = false;
        if (e.type === "pointerup" && !multi && moved < 0.015) { this.vel = 0; if (clickable(at(e))) this.next(at(e)); }
      };
      c.addEventListener("pointerup", up);
      c.addEventListener("pointercancel", up);
      c.addEventListener("wheel", (e) => { e.preventDefault(); zoom(-e.deltaY * 0.0011); }, { passive: false });
    }
  }

  // =========================================================================
  // Bağlantı: Ay sahnesi -> kelebek -> buket -> kalp -> zambaklar -> mektup -> isimler
  // =========================================================================
  window.addEventListener("DOMContentLoaded", () => {
    const app = window.sceneApp;
    const hint = document.getElementById("sceneHint");
    let love = null;
    try {
      love = new LoveScenes(app, document.getElementById("fx"), hint);
    } catch (err) {
      console.error("Devam sahneleri başlatılamadı:", err);
    }
    window.loveScenes = love;
    if (love) {
      app.onButterfly = () => love.start("buket", true);
      app.butterflyAt = () => love.scenes[0].screen();
    }
    app.onTransitionReady = () => {
      if (!love) { hint.textContent = METIN.isimler.join(" ♥ "); hint.classList.add("on"); }
    };
    app.onReset = () => { hint.classList.remove("on"); if (love) love.stop(); };

    const id = location.hash.slice(1);
    if (love && ORDER.includes(id)) { app.jumpTo("transition"); love.start(id); }
  });
})();
