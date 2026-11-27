/*
 * Jardín "I Love You": un corazón 3D cromado escrito con "te amo" en 114
 * idiomas que gira, rodeado de un jardín de rosas ASCII. Al tocar el corazón
 * se abre el calendario de adviento (cargado bajo demanda).
 *
 * WebGL2 puro (sin three.js) para que la primera carga sea liviana.
 */
import idiomas from '../data/idiomas.json';
import { mulberry32 } from './random.js';
import { buildRose, renderRoseFrame, ROSE_W, ROSE_H } from './rose.js';
import * as SH from './shaders.js';
import { unlockAudioContext, createSilentLoop, playQuietly } from './iosAudio.js';

// Espacio lógico del corazón (px)
const W = 1080, H = 960, S = 2, CX = 540, CY = 480, HW = 840, GAP = 14, ROW = 21;
const MONO = 'ui-monospace,SFMono-Regular,Menlo,Consolas,"DejaVu Sans Mono",monospace';
const PINK = 'rgb(255,122,182)';
const RTL = new Set(['Arabic', 'Hebrew', 'Persian', 'Pashto', 'Urdu', 'Yiddish', 'Uyghur', 'Uighur']);
const FONT_FAMILIES = ['Noto Sans', 'Noto Sans Arabic', 'Noto Sans Hebrew', 'Noto Sans Devanagari', 'Noto Sans Thai', 'Noto Sans Bengali', 'Noto Sans Tamil', 'Noto Sans Armenian', 'Noto Sans Georgian', 'Noto Sans Ethiopic', 'Noto Sans Khmer', 'Noto Sans Lao', 'Noto Sans Myanmar', 'Noto Sans Gurmukhi', 'Noto Sans Gujarati', 'Noto Sans Telugu', 'Noto Sans Kannada', 'Noto Sans Malayalam', 'Noto Sans Sinhala', 'Noto Sans KR', 'Noto Sans JP', 'Noto Sans SC', 'Noto Sans TC'];
// Contorno de medio corazón (normalizado), se refleja para el otro lado
const HALF = [[0,-0.3575],[0.0301,-0.3662],[0.0563,-0.3844],[0.0825,-0.4024],[0.109,-0.4199],[0.1373,-0.4328],[0.1671,-0.4422],[0.1981,-0.4489],[0.231,-0.4507],[0.264,-0.4489],[0.2947,-0.4418],[0.3236,-0.43],[0.349,-0.41],[0.3738,-0.3887],[0.3993,-0.3687],[0.4241,-0.3474],[0.4442,-0.322],[0.4604,-0.295],[0.4741,-0.267],[0.4852,-0.2379],[0.4928,-0.2073],[0.4964,-0.1751],[0.4982,-0.1421],[0.4969,-0.109],[0.4928,-0.077],[0.4857,-0.0462],[0.4767,-0.0162],[0.465,0.0126],[0.4513,0.0406],[0.4351,0.0676],[0.4176,0.0941],[0.3988,0.12],[0.3788,0.1454],[0.3562,0.1698],[0.3319,0.1923],[0.3075,0.2149],[0.2826,0.2362],[0.2577,0.2575],[0.2329,0.2788],[0.208,0.3001],[0.1831,0.3214],[0.1577,0.3414],[0.1323,0.3614],[0.1069,0.3815],[0.0809,0.4002],[0.0548,0.4185],[0.028,0.4352],[0,0.4489]];

const wait = ms => new Promise(r => setTimeout(r, ms));

export class GardenEngine {
  /**
   * @param {object} els  elementos del DOM: root, gl, hud, link, cursor, cursorIn, safe
   * @param {object} [opts] glow, trail (bool) y density (0.5–2)
   */
  constructor(els, opts = {}) {
    this.els = els;
    this.opts = { glow: true, trail: true, density: 1, ...opts };
    this.alive = true; this.clock = 0; this.lastF = -1; this.paused = false; this.stats = null;
    this.readSafeArea();
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerdown', this.onMove);
    document.addEventListener('pointerleave', this.onLeave);
    window.addEventListener('click', this.onClick);
    els.gl.addEventListener('webglcontextlost', this.onContextLost);
    els.gl.addEventListener('webglcontextrestored', this.onContextRestored);
    {
      const d = Math.min(window.devicePixelRatio || 1, 2), h = els.hud;
      h.width = Math.round(innerWidth * d); h.height = Math.round(innerHeight * d); this.hudU = d;
    }
    this.drawHud(0);
    this.init().catch(e => {
      console.error(e);
      this.err = String((e && e.message) || e);
      this.drawHud(0);
    });
  }

  destroy() {
    this.alive = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerdown', this.onMove);
    document.removeEventListener('pointerleave', this.onLeave);
    window.removeEventListener('click', this.onClick);
    this.els.gl.removeEventListener('webglcontextlost', this.onContextLost);
    this.els.gl.removeEventListener('webglcontextrestored', this.onContextRestored);
    clearTimeout(this.rt); clearTimeout(this.advT);
    if (this.adv) this.adv.destroy();
    if (this.sil) { this.sil.pause(); URL.revokeObjectURL(this.sil.src); }
    if (this.actx) this.actx.close().catch(() => {});
  }

  setOptions(opts) {
    const dens = this.opts.density;
    this.opts = { ...this.opts, ...opts };
    if (this.opts.density !== dens) this.needResize = true;
  }

  /** Márgenes seguros del iPhone (notch / barra de inicio), en px CSS. */
  readSafeArea() {
    const p = this.els.safe;
    if (!p) { this.safeT = this.safeB = 0; return; }
    const cs = getComputedStyle(p);
    this.safeT = parseFloat(cs.paddingTop) || 0;
    this.safeB = parseFloat(cs.paddingBottom) || 0;
  }

  /* ---------- carga ---------- */

  async loadFonts(data) {
    this.FONT = '500 19px ' + FONT_FAMILIES.map(f => '"' + f + '"').join(',') + ',system-ui,sans-serif';
    await Promise.race([wait(5000), Promise.all(FONT_FAMILIES.map(f => new Promise(res => {
      const l = document.createElement('link'); l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?family=' + f.replace(/ /g, '+') + ':wght@500&display=swap';
      l.onload = l.onerror = res; document.head.appendChild(l);
    })))]);
    await Promise.race([wait(8000), Promise.all(data.map(p => document.fonts.load(this.FONT, p[1]).catch(() => 0)))]);
  }

  async init() {
    const data = idiomas;
    await this.loadFonts(data);
    if (!this.alive) return;
    const rnd = mulberry32(20260214);

    // máscara del corazón
    const poly = HALF.map(p => [CX + p[0] * HW, CY + p[1] * HW]);
    for (let i = HALF.length - 2; i >= 1; i--) poly.push([CX - HALF[i][0] * HW, CY + HALF[i][1] * HW]);
    const rasterMask = (sc) => {
      const c = document.createElement('canvas'); c.width = W * sc; c.height = H * sc;
      const x = c.getContext('2d', { willReadFrequently: true }); x.scale(sc, sc); x.beginPath();
      poly.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath(); x.fill();
      return x.getImageData(0, 0, W * sc, H * sc).data;
    };
    const m1 = rasterMask(1), m2 = rasterMask(S);
    const mask = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) mask[i] = m1[i * 4 + 3] > 127 ? 1 : 0;

    // transformada de distancia (chamfer) → relieve inflado
    const d = new Float32Array(W * H), D2 = Math.SQRT2;
    for (let i = 0; i < W * H; i++) d[i] = mask[i] ? 1e9 : 0;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (d[i] > 0) d[i] = Math.min(d[i], d[i - 1] + 1, d[i - W] + 1, d[i - W - 1] + D2, d[i - W + 1] + D2); }
    let maxD = 0;
    for (let y = H - 2; y > 0; y--) for (let x = W - 2; x > 0; x--) { const i = y * W + x; if (d[i] > 0) { d[i] = Math.min(d[i], d[i + 1] + 1, d[i + W] + 1, d[i + W + 1] + D2, d[i + W - 1] + D2); if (d[i] > maxD) maxD = d[i]; } }
    const gs = (v, m, s) => Math.exp(-((v - m) * (v - m)) / (2 * s * s));
    const Z = new Float32Array(W * H), tmp = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) {
      if (!mask[i]) { Z[i] = 22; continue; }
      const dd = d[i] - 0.5, rad = 1 - dd / maxD;
      Z[i] = 22 + 70 * Math.sqrt(Math.max(0, 1 - rad * rad)) + 10 * gs(dd, 14, 5) - 7 * gs(dd, 34, 7);
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < H; y++) for (let x = 2; x < W - 2; x++) { const i = y * W + x; tmp[i] = (Z[i - 2] + Z[i - 1] + Z[i] + Z[i + 1] + Z[i + 2]) / 5; }
      for (let y = 2; y < H - 2; y++) for (let x = 0; x < W; x++) { const i = y * W + x; Z[i] = (tmp[i - 2 * W] + tmp[i - W] + tmp[i] + tmp[i + W] + tmp[i + 2 * W]) / 5; }
    }

    // malla de las caras (grilla de 2 px)
    const ST = 2, gw = W / ST, gh = H / ST, idx = new Int32Array(gw * gh).fill(-1), fv = [], fi = [];
    const near = (x, y) => { for (let b = -2; b <= 2; b += 2) for (let a = -2; a <= 2; a += 2) { const xx = x + a, yy = y + b; if (xx >= 0 && yy >= 0 && xx < W && yy < H && mask[yy * W + xx]) return true; } return false; };
    for (let gy = 1; gy < gh - 1; gy++) for (let gx = 1; gx < gw - 1; gx++) {
      const x = gx * ST, y = gy * ST; if (!near(x, y)) continue;
      const i = y * W + x, ax = (Z[i + 1] - Z[i - 1]) / 2, ay = (Z[i + W] - Z[i - W]) / 2, l = Math.hypot(ax, ay, 1);
      idx[gy * gw + gx] = fv.length / 5; fv.push(x, y, Z[i], -ax / l, -ay / l);
    }
    for (let gy = 0; gy < gh - 1; gy++) for (let gx = 0; gx < gw - 1; gx++) {
      const a = idx[gy * gw + gx], b = idx[gy * gw + gx + 1], c = idx[(gy + 1) * gw + gx], e = idx[(gy + 1) * gw + gx + 1];
      if (a >= 0 && b >= 0 && c >= 0 && e >= 0) fi.push(a, b, c, b, e, c);
    }

    // malla de la pared lateral
    const pts = []; let L = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(len / 4);
      for (let k = 0; k < n; k++) pts.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, L + len * k / n]);
      L += len;
    }
    const np = pts.length, sv = [], si = [];
    const en = i => { const a = pts[i % np], b = pts[(i + 1) % np], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; };
    for (let i = 0; i <= np; i++) {
      const p = pts[i % np], n0 = en((i + np - 1) % np), n1 = en(i % np);
      let nx = n0[0] + n1[0], ny = n0[1] + n1[1]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      const u = i === np ? 1 : p[2] / L;
      sv.push(p[0], p[1], -23, nx, ny, u, 0, p[0], p[1], 23, nx, ny, u, 1);
      if (i < np) { const k = i * 2; si.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }

    // hojas de texto: frases empacadas por renglón dentro del corazón
    const mc = document.createElement('canvas').getContext('2d'); mc.font = this.FONT;
    const wd = data.map(p => mc.measureText(p[1]).width), use = new Array(data.length).fill(0);
    const letters = data.map(p => Array.from(p[1]).filter(ch => ch.trim()).length);
    const all = data.map((_, i) => i);
    let nPhr = 0, nLet = 0;
    const pack = (Wd, pool, rep) => {
      let best = null;
      for (let a = 0; a < 60; a++) {
        const row = [], used = new Set(); let rem = Wd;
        for (;;) {
          const need = row.length ? GAP : 0, c = pool.filter(k => (rep ? row[row.length - 1] !== k : !used.has(k)) && wd[k] + need <= rem);
          if (!c.length) break;
          let k = c[rnd() * c.length | 0];
          for (let j = 0; j < 2; j++) { const k2 = c[rnd() * c.length | 0]; if (use[k2] < use[k]) k = k2; }
          row.push(k); used.add(k); rem -= wd[k] + need;
        }
        if (!row.length) continue;
        const score = row.length > 1 ? rem / (row.length - 1) : 1e3 + rem;
        if (!best || score < best.score) best = { row, rem, score };
      }
      return best;
    };
    const makeSheet = (w, h, spans, pool, rep, maskData) => {
      const c = document.createElement('canvas'); c.width = Math.round(w * S); c.height = Math.round(h * S);
      const tw = c.width, th = c.height, x = c.getContext('2d', { willReadFrequently: true });
      x.scale(S, S); x.font = this.FONT; x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.textAlign = 'left';
      const rev = new Uint8Array(tw * th);
      for (const sp of spans) {
        const b = pack(sp.x1 - sp.x0, pool, rep); if (!b) continue;
        const n = b.row.length, gap = n > 1 ? GAP + b.rem / (n - 1) : 0; let cx = n > 1 ? sp.x0 : sp.x0 + b.rem / 2;
        for (const k of b.row) {
          use[k]++; nPhr++; nLet += letters[k];
          x.fillText(data[k][1], cx, sp.y + 10.5);
          const st = 0.1 + rnd() * 2.4, rtl = RTL.has(data[k][0]), ww = wd[k];
          const px0 = Math.max(0, Math.floor((cx - gap / 2) * S)), px1 = Math.min(tw, Math.ceil((cx + ww + gap / 2) * S));
          const py0 = Math.max(0, Math.floor(sp.y * S)), py1 = Math.min(th, Math.ceil((sp.y + ROW) * S));
          for (let px = px0; px < px1; px++) {
            let f = Math.min(1, Math.max(0, (px / S - cx) / ww)); if (rtl) f = 1 - f;
            const v = Math.round((st + 0.3 * f) / 3 * 255);
            for (let py = py0; py < py1; py++) rev[py * tw + px] = v;
          }
          cx += ww + gap;
        }
      }
      // R = tinta, G = momento de revelado, B = máscara
      const img = x.getImageData(0, 0, tw, th), q = img.data;
      for (let i = 0, j = 0; i < tw * th; i++, j += 4) { q[j] = q[j + 3]; q[j + 1] = rev[i]; q[j + 2] = maskData ? maskData[j + 3] : 255; q[j + 3] = 255; }
      return img;
    };
    const heartSpans = [];
    for (let y = 102; y + 20 < H; y += ROW) {
      let run = -1;
      for (let x = 0; x < W; x++) {
        const on = mask[(y + 2) * W + x] && mask[(y + 10) * W + x] && mask[(y + 19) * W + x];
        if (on && run < 0) run = x;
        if (!on && run >= 0) { if (x - run > 34) heartSpans.push({ x0: run + 1, x1: x - 1, y }); run = -1; }
      }
    }

    // WebGL2
    const gl = this.els.gl.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 no disponible');
    this.gl = gl;
    const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE), aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    const front = makeSheet(W, H, heartSpans, all, false, m2), back = makeSheet(W, H, heartSpans, all, false, m2);
    let shortPool = all.filter(k => wd[k] < 115); if (shortPool.length < 8) shortPool = all.slice().sort((a, b) => wd[a] - wd[b]).slice(0, 30);
    const sideS = L * S <= maxTex ? 1 : maxTex / (L * S);
    const side = makeSheet(L * sideS, 44, [{ x0: 0, x1: L * sideS - GAP, y: 1 }, { x0: 0, x1: L * sideS - GAP, y: 22 }], shortPool, true, null);
    this.stats = { langs: data.length, phrases: nPhr, letters: nLet };

    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const prog = (vs, fs) => {
      const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const nm = gl.getActiveUniform(p, i).name; u[nm] = gl.getUniformLocation(p, nm); }
      return { p, u };
    };
    const hw = new Float32Array(H);
    for (let y = 0; y < H; y++) { let m = 0; for (let x = 0; x < W; x++) if (mask[y * W + x]) m = Math.max(m, Math.abs(x - CX)); hw[y] = m; }
    const sheetTex = (img) => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      return t;
    };
    const target = (w, h, depth) => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      let r = null;
      if (depth) { r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r); }
      gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      return { t, f, w, h, r };
    };
    const vao = (verts, inds, stride, uv) => {
      const v = gl.createVertexArray(); gl.bindVertexArray(v);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 12);
      if (uv) { gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 20); }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(inds), gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      return { v, n: inds.length };
    };
    const R = this.R = {
      sceneP: prog(SH.SCENE_VS, SH.SCENE_FS), accP: prog(SH.FULLSCREEN_VS, SH.ACCUM_FS),
      blurP: prog(SH.FULLSCREEN_VS, SH.BLUR_FS), compP: prog(SH.FULLSCREEN_VS, SH.COMPOSITE_FS),
      quadP: prog(SH.QUAD_VS, SH.QUAD_FS),
      tFront: sheetTex(front), tBack: sheetTex(back), tSide: sheetTex(side),
      face: vao(fv, fi, 20, false), wall: vao(sv, si, 28, true), empty: gl.createVertexArray(),
      cur: 0, target, hw
    };
    this.rose = buildRose();
    R.vars = [0, 1, 2, 3].map(i => {
      const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return { tex, buf: new Uint8Array(ROSE_W * ROSE_H * 4), tOff: 30 + i * 9.1, yaw0: [-0.5, 0.15, 0.6, -0.15][i], delay: i * 0.2 };
    });
    this.resize();
    gl.depthFunc(gl.LEQUAL);
    // precarga el calendario mientras se ve la intro
    this.advT = setTimeout(() => { if (this.alive) this.loadAdvent().catch(() => 0); }, 1500);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  /* ---------- bucle ---------- */

  tick = (now) => {
    if (!this.alive) return;
    this.raf = requestAnimationFrame(this.tick);
    if (this.gardenOff || this.contextLost) { this.last = now; return; }
    if (this.needResize) { this.needResize = false; this.resize(); }
    if (!this.paused) this.clock += Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const f = Math.floor(this.clock * 30); // 30 fps fijos: el diseño está animado a 30
    if (f !== this.lastF) { this.lastF = f; this.renderFrame(f / 30); this.drawHud(f / 30); }
  };

  renderFrame(t) {
    const gl = this.gl, R = this.R, th = 2 * Math.PI * t / 10;
    const { glow, trail } = this.opts;
    const bind = (unit, tex) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); };
    const to = (tg) => { gl.bindFramebuffer(gl.FRAMEBUFFER, tg ? tg.f : null); gl.viewport(0, 0, tg ? tg.w : gl.drawingBufferWidth, tg ? tg.h : gl.drawingBufferHeight); };
    // rosas: rasterizado + física del vaivén
    for (const v of R.vars) renderRoseFrame(this.rose, gl, v, t, this.clock);
    for (const it of R.inst) { it.vel += (-60 * it.lean - 4.5 * it.vel) / 30; it.lean = Math.max(-0.075, Math.min(0.075, it.lean + it.vel / 30)); it.glow *= 0.9; }
    const roses = (front) => {
      const Q = R.quadP; gl.useProgram(Q.p); gl.bindVertexArray(R.empty); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.uniform1i(Q.u.uTex, 0); gl.uniform1f(Q.u.uA, this.rose.ay / ROSE_H);
      const X = lx => (lx * R.sc + R.vx) / R.cw * 2 - 1, Y = ly => 1 - (ly * R.sc + R.vy) / R.ch * 2, ro = this.rose;
      for (const it of R.inst) {
        if (it.front !== front) continue;
        const x0 = it.x - ro.ax * it.s, y0 = it.by - ro.ay * it.s;
        bind(0, R.vars[it.v].tex); gl.uniform4f(Q.u.uR, X(x0), Y(y0), X(x0 + ROSE_W * it.s), Y(y0 + ROSE_H * it.s)); gl.uniform1f(Q.u.uDim, it.dim * (1 + 1.3 * it.glow) + 0.25 * it.glow); gl.uniform1f(Q.u.uLean, it.lean); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      gl.disable(gl.BLEND);
    };
    // escena: rosas de atrás → corazón → rosas de adelante
    to(R.scene); gl.clearColor(0, 0, 0, 1); gl.clearDepth(1); gl.disable(gl.DEPTH_TEST); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    roses(false);
    gl.viewport(Math.round(R.vx), Math.round(R.vy), Math.round(W * R.sc), Math.round(H * R.sc)); gl.enable(gl.DEPTH_TEST);
    let P = R.sceneP; gl.useProgram(P.p);
    gl.uniform1f(P.u.uCos, Math.cos(th)); gl.uniform1f(P.u.uSin, Math.sin(th)); gl.uniform1f(P.u.uT, t); gl.uniform1i(P.u.uSheet, 0);
    gl.bindVertexArray(R.face.v); gl.uniform1i(P.u.uMode, 0);
    gl.uniform1f(P.u.uSign, 1); bind(0, R.tFront); gl.drawElements(gl.TRIANGLES, R.face.n, gl.UNSIGNED_INT, 0);
    gl.uniform1f(P.u.uSign, -1); bind(0, R.tBack); gl.drawElements(gl.TRIANGLES, R.face.n, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(R.wall.v); gl.uniform1i(P.u.uMode, 1); gl.uniform1f(P.u.uSign, 1); bind(0, R.tSide);
    gl.drawElements(gl.TRIANGLES, R.wall.n, gl.UNSIGNED_INT, 0);
    gl.disable(gl.DEPTH_TEST); gl.viewport(0, 0, R.cw, R.ch); roses(true); gl.bindVertexArray(R.empty);
    const tri = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
    // estela
    const prev = R.acc[R.cur], next = R.acc[1 - R.cur];
    to(next); P = R.accP; gl.useProgram(P.p); bind(0, prev.t); bind(1, R.scene.t);
    gl.uniform1i(P.u.uPrev, 0); gl.uniform1i(P.u.uScene, 1); gl.uniform1f(P.u.uDecay, trail && !this.clearAcc ? 0.35 : 0); tri();
    R.cur = 1 - R.cur; this.clearAcc = false;
    // brillo
    P = R.blurP; gl.useProgram(P.p); gl.uniform1i(P.u.uTex, 0);
    const blur = (src, dst, dx, dy) => { to(dst); bind(0, src.t); gl.uniform2f(P.u.uDir, dx, dy); tri(); };
    blur(next, R.fA, R.sc / R.cw, 0); blur(R.fA, R.fB, 0, R.sc / R.ch);
    blur(R.fB, R.wA, 4 * R.sc / R.cw, 0); blur(R.wA, R.wB, 0, 4 * R.sc / R.ch);
    to(null); P = R.compP; gl.useProgram(P.p); bind(0, next.t); bind(1, R.fB.t); bind(2, R.wB.t);
    gl.uniform1i(P.u.uA, 0); gl.uniform1i(P.u.uF, 1); gl.uniform1i(P.u.uW, 2);
    gl.uniform1f(P.u.uGF, glow ? 0.75 : 0); gl.uniform1f(P.u.uGW, glow ? 0.45 : 0); tri();
  }

  /* ---------- calendario de adviento ---------- */

  loadAdvent() {
    if (!this.advP) {
      this.advP = Promise.all([import('../advent/adviento.js'), import('../data/regalos.json')])
        .then(([mod, data]) => { this.adv = mod; this.advData = data.default; });
      this.advP.catch(e => { this.advP = null; console.error(e); });
    }
    return this.advP;
  }

  onClick = (e) => {
    const R = this.R;
    if (this.advOpen || !R || !R.hw || !R.inst) return;
    if (e.target && e.target.closest && e.target.closest('a')) return;
    const lx = (e.clientX * R.cw / innerWidth - R.vx) / R.sc, ly = Math.round((e.clientY * R.ch / innerHeight - R.vy) / R.sc);
    if (!(ly >= 0 && ly < H && Math.abs(lx - CX) < R.hw[ly])) return; // solo el corazón abre
    this.advOpen = true;
    // todo lo de audio tiene que pasar aquí, dentro del toque
    this.actx = unlockAudioContext(this.actx);
    if (!this.sil) { try { this.sil = createSilentLoop(); } catch { /* sin <audio> */ } }
    if (this.sil) playQuietly(this.sil);
    this.loadAdvent().then(() => {
      if (!this.alive) return;
      this.adv.open({
        audio: this.actx, keep: this.sil, data: this.advData, garden: this.els.root,
        base: import.meta.env.BASE_URL,
        onHidden: () => { this.gardenOff = true; },
        onClose: () => { this.gardenOff = false; this.advOpen = false; this.last = performance.now(); this.lastF = -1; this.clearAcc = true; }
      });
    }).catch(() => { this.advOpen = false; });
  };

  /* ---------- entrada ---------- */

  onKey = (e) => {
    if (e.code === 'Space') { e.preventDefault(); this.paused = !this.paused; }
    else if (e.key === 'r' || e.key === 'R') { this.clock = 0; this.lastF = -1; this.clearAcc = true; }
    else if ((e.key === 's' || e.key === 'S') && this.R) this.screenshot();
  };

  /** Captura PNG (tecla S en computador). */
  screenshot() {
    // sin preserveDrawingBuffer: se re-dibuja el frame y se copia en el mismo tick
    this.renderFrame(this.lastF / 30);
    const c = document.createElement('canvas'), g0 = this.els.gl; c.width = g0.width; c.height = g0.height;
    const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(g0, 0, 0); x.drawImage(this.els.hud, 0, 0, c.width, c.height);
    c.toBlob(b => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'i_love_you_' + this.clock.toFixed(2) + 's.png'; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
  }

  onLeave = () => { const c = this.els.cursor; if (c) c.style.opacity = 0; this.mx = null; };

  onMove = (e) => {
    const c = this.els.cursor, ci = this.els.cursorIn;
    if (c && e.pointerType === 'mouse') { c.style.opacity = 1; c.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)'; }
    const R = this.R; if (!R || !R.inst) return;
    const lx = (e.clientX * R.cw / innerWidth - R.vx) / R.sc, ly = (e.clientY * R.ch / innerHeight - R.vy) / R.sc;
    const dx = this.mx == null ? 0 : lx - this.mx; this.mx = lx;
    let hit = false;
    for (const it of R.inst) {
      const cy = it.by - 520 * it.s, ax = Math.abs(lx - it.x);
      if (!((ax < 220 * it.s && Math.abs(ly - cy) < 170 * it.s) || (ax < 45 * it.s && ly > cy && ly < it.by))) continue;
      hit = true; it.glow = 1;
      it.vel += Math.max(-0.05, Math.min(0.05, dx / (ROSE_W * it.s))) * 14 + (dx === 0 ? (lx < it.x ? 0.25 : -0.25) : 0);
    }
    const over = e.target && e.target.closest && e.target.closest('a');
    if (ci) { ci.style.transform = over ? 'scale(1.6)' : hit ? 'scale(1.3)' : 'scale(1)'; ci.style.color = over || hit ? '#fff' : PINK; }
  };

  onResize = () => { clearTimeout(this.rt); this.rt = setTimeout(() => { this.readSafeArea(); this.needResize = true; }, 120); };

  // iOS puede descartar el contexto WebGL si la app pasa mucho tiempo en segundo plano
  onContextLost = (e) => { e.preventDefault(); this.contextLost = true; };
  onContextRestored = () => { window.location.reload(); };

  resize() {
    const gl = this.gl, R = this.R; if (!R) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2); let cw = innerWidth * dpr, ch = innerHeight * dpr;
    // tope de ~4,2 MP por render target (iPhone: DPR 3 → se usa 2 y se limita)
    const k = Math.sqrt(Math.min(1, 4.2e6 / (cw * ch))); cw = Math.max(2, Math.round(cw * k)); ch = Math.max(2, Math.round(ch * k));
    const cv = this.els.gl, hud = this.els.hud; cv.width = cw; cv.height = ch; hud.width = cw; hud.height = ch;
    (R.tg || []).forEach(t => { gl.deleteTexture(t.t); gl.deleteFramebuffer(t.f); if (t.r) gl.deleteRenderbuffer(t.r); });
    const T = R.target, d = n => T(Math.max(1, cw / n | 0), Math.max(1, ch / n | 0));
    R.scene = T(cw, ch, true); R.acc = [T(cw, ch), T(cw, ch)]; R.fA = d(2); R.fB = d(2); R.wA = d(4); R.wB = d(4);
    R.tg = [R.scene, R.acc[0], R.acc[1], R.fA, R.fB, R.wA, R.wB];
    R.cw = cw; R.ch = ch; R.sc = Math.min(cw / W, ch / H); R.vx = (cw - W * R.sc) / 2; R.vy = (ch - H * R.sc) / 2;
    this.hudU = Math.max(R.sc, 0.75 * cw / innerWidth);
    // distribución del jardín, en px lógicos del corazón
    const rnd = mulberry32(77123);
    const X0 = -R.vx / R.sc, X1 = W - X0, Y1 = H + R.vy / R.sc, inst = [], dens = this.opts.density;
    const SC = [0.14, 0.17, 0.21, 0.26, 0.32, 0.4, 0.52, 0.68], TOP = [0.02, 0.11, 0.2, 0.3, 0.41, 0.53, 0.67, 0.84], DIM = [0.2, 0.26, 0.33, 0.42, 0.54, 0.68, 0.84, 1];
    const hu = this.hudU / R.sc, Y0 = -R.vy / R.sc;
    for (let i = 0; i < 8; i++) {
      const f = i / 7, s = SC[i], baseY = Y0 + (Y1 - Y0) * TOP[i] + 660 * s, dim = DIM[i], step = (620 + 230 * (1 - f)) * s / dens;
      for (let x = X0 - step * rnd(); x < X1 + step; x += step * (0.75 + 0.5 * rnd())) {
        const by = baseY + (rnd() - 0.5) * 80 * s, v = rnd() * 4 | 0, front = by > 870;
        if (front) { const yy = Math.round(by - 620 * s), h = yy >= 0 && yy < H ? R.hw[yy] : 0; if (h > 0 && Math.abs(x - CX) < h + 190 * s) continue; }
        if (x - X0 - 150 * s < 250 * hu && by - 660 * s > Y1 - 200 * hu) continue; // deja libre la esquina del texto
        inst.push({ x, by, s, dim, v, front, lean: 0, vel: 0, glow: 0 });
      }
    }
    R.inst = inst.sort((a, b) => a.by - b.by);
    this.lastF = -1;
  }

  /* ---------- HUD (textos en canvas 2D) ---------- */

  drawHud(t) {
    const c = this.els.hud; if (!c) return;
    const x = c.getContext('2d'), u = this.hudU || 1, LW = c.width / u, LH = c.height / u;
    const toLog = c.width / innerWidth / u; // px CSS → px lógicos del HUD
    const sT = this.safeT * toLog, sB = this.safeB * toLog;
    x.setTransform(u, 0, 0, u, 0, 0); x.clearRect(0, 0, LW, LH);
    {
      const a = this.els.link, k = u * innerWidth / c.width;
      if (a && this.linkK !== k) { this.linkK = k; a.style.left = 28 * k + 'px'; a.style.bottom = (72 * k + this.safeB) + 'px'; a.style.fontSize = 17 * k + 'px'; }
    }
    { const g = x.createRadialGradient(0, LH, 60, 0, LH, 320); g.addColorStop(0, 'rgba(0,0,0,0.92)'); g.addColorStop(0.55, 'rgba(0,0,0,0.8)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, LH - 320, 320, 320); }
    x.font = '17px ' + MONO; x.textBaseline = 'alphabetic';
    x.fillStyle = 'rgb(120,112,128)'; x.textAlign = 'left';
    const s = this.stats;
    const lines = [this.err ? 'error: ' + this.err : (s ? 'languages ' + s.langs + '   phrases ' + s.phrases : 'loading…'), s ? 'letters ' + s.letters : ''];
    lines.forEach((l, i) => x.fillText(l, 28, LH - 28 - sB - (1 - i) * 24));
    x.fillStyle = PINK; x.textAlign = 'right';
    const txt = 't ' + t.toFixed(2).padStart(5, '0') + 's';
    x.fillText(txt, LW - 28, 44 + sT);
    if ((t * 2) % 1 < 0.5) x.fillText('●', LW - 28 - x.measureText(txt).width - 10, 44 + sT);
    if (this.R && t > 5 && !this.advOpen) {
      const hy = Math.min(LH - 96 - sB, LH / 2 + 395 * this.R.sc / u + 34);
      x.textAlign = 'center'; x.font = '15px ' + MONO;
      x.fillStyle = 'rgba(255,190,222,' + (0.55 + 0.4 * Math.sin(t * 2.6)).toFixed(3) + ')';
      x.fillText('[ toca el corazón ]', LW / 2, hy);
    }
  }
}
