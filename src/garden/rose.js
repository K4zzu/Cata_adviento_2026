/*
 * Rosa ASCII en plena floración — port de ROSE/rose.py (JIN2, @jin_22ee).
 * La geometría se genera una vez (buildRose) y cada variante del jardín se
 * rasteriza por CPU a una textura de 684×952 en cada frame (renderRoseFrame).
 */
import { mulberry32 } from './random.js';

export const ROSE_W = 684;
export const ROSE_H = 952;
const COLS = 120, ROWS = 68, C0 = 22, GC = 76, ASP = 1080 / 952, TAU = Math.PI * 2;
const MONO = '15px ui-monospace,SFMono-Regular,Menlo,Consolas,"DejaVu Sans Mono",monospace';

export function buildRose() {
  const PI = Math.PI, HEAD = 0.22, sin = Math.sin, cos = Math.cos;
  const P = [], N = [], KD = [], PT = [], OR = [], LO = [], PJ = [], DS = [];
  const add = (p, n, kd, pt, or, lo, pj, ds) => { P.push(p[0], p[1], p[2]); N.push(n[0], n[1], n[2]); KD.push(kd); PT.push(pt); OR.push(or); LO.push(lo); PJ.push(pj); DS.push(ds); };
  const curve = s => [0.045 * sin(s * 3.1 + 0.4) - 0.02, -1.15 + s * (HEAD + 1.15), 0.02 * sin(s * 2)];
  const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const gridN = (g, rows, cols) => {
    const out = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const du = sub(g[r * cols + Math.min(c + 1, cols - 1)], g[r * cols + Math.max(c - 1, 0)]), dv = sub(g[Math.min(r + 1, rows - 1) * cols + c], g[Math.max(r - 1, 0) * cols + c]);
      out.push(nrm(cross(du, dv)));
    }
    return out;
  };
  // tallo
  for (let i = 0; i < 260; i++) for (let j = 0; j < 14; j++) {
    const s = i / 259, phi = TAU * j / 14, c = curve(s), r = 0.026 + 0.006 * (1 - s), n = [cos(phi), 0, sin(phi)];
    add([c[0] + n[0] * r, c[1], c[2] + n[2] * r], n, 0, 0, s, 0, 0, 1);
  }
  // hojas
  [[0.32, -1, 0.42, 0.35, 1], [0.55, 1, 0.36, 0.45, -1]].forEach((L, li) => {
    const at = L[0], len = L[2], base = curve(at), d = nrm([L[1] * cos(L[3]), sin(L[3]), 0.25 * L[4]]), wide = nrm(cross(d, [0, 0, 1])), up = cross(wide, d), g = [], ss = [];
    for (let r = 0; r < 25; r++) for (let c = 0; c < 70; c++) {
      const s = c / 69, w = -1 + 2 * r / 24, hw = 0.15 * Math.pow(Math.max(0, sin(PI * s)), 0.75) * len / 0.42, f = 0.07 + s * len, e = w * hw, u = 0.05 * Math.abs(w) - 0.10 * s * s;
      g.push([base[0] + d[0] * f + wide[0] * e + up[0] * u, base[1] + d[1] * f + wide[1] * e + up[1] * u, base[2] + d[2] * f + wide[2] * e + up[2] * u]); ss.push(s);
    }
    gridN(g, 25, 70).forEach((n, k) => { const sg = n[0] * up[0] + n[1] * up[1] + n[2] * up[2] < 0 ? -1 : 1; add(g[k], [n[0] * sg, n[1] * sg, n[2] * sg], 1, 1 + li, at + 0.05 + ss[k] * 0.25, 0, 0, 1); });
  });
  // sépalos
  for (let i = 0; i < 5; i++) for (let r = 0; r < 9; r++) for (let c = 0; c < 34; c++) {
    const s = c / 33, w = -1 + 2 * r / 8, beta = 1.4 + 1.3 * s, Ls = 0.30, a = TAU * i / 5 + 0.3, rr = 0.045 + Ls * s * sin(beta);
    const ang = a + w * 0.10 * Math.pow(1 - s, 1.3) / Math.max(rr / 0.2, 0.25);
    add([cos(ang) * rr, HEAD + 0.02 + Ls * s * cos(beta), sin(ang) * rr], nrm([cos(ang) * cos(beta), -sin(beta), sin(ang) * cos(beta)]), 2, 3, 1 + 0.1 * s, 0, 0, 1);
  }
  // pétalos
  const petal0 = KD.length, NT = 1300, NX = 40, g = [], meta = [], outer = [];
  for (let r = 0; r < NX; r++) for (let c = 0; c < NT; c++) {
    const XX = r / (NX - 1), thn = c / (NT - 1), TH = 2.2 * PI + 17.8 * PI * thn, phi = PI / 2 * Math.exp(-TH / (5.6 * PI));
    const m = (3.6 * TH) % TAU, q = 1.25 * Math.pow(1 - m / PI, 2) - 0.25, X = 1 - 0.5 * q * q;
    const yy = 1.95653 * XX * XX * Math.pow(1.27689 * XX - 1, 2) * sin(phi), rad = X * (XX * sin(phi) + yy * cos(phi));
    g.push([rad * sin(TH) * 0.8, X * (XX * cos(phi) - yy * sin(phi)) * 0.8 + HEAD, rad * cos(TH) * 0.8]);
    meta.push([TH, XX, 1 - thn, Math.floor(3.6 * TH / TAU) - 3]);
  }
  gridN(g, NX, NT).forEach((n, k) => {
    const m = meta[k], sg = n[0] * sin(m[0]) + n[1] * 0.2 + n[2] * cos(m[0]) < 0 ? -1 : 1, V = m[1], SJ = m[2];
    if (SJ > 0.55) outer.push(petal0 + k);
    add(g[k], [n[0] * sg, n[1] * sg, n[2] * sg], V > 0.93 ? 4 : 3, 10 + m[3], 1.10 + V * 0.42 + SJ * 0.10, Math.min(1, Math.max(0, (SJ - 0.45) / 0.55)) * V * V, m[3], 0.74 + 0.26 * SJ);
  });
  const rnd = mulberry32(1331);
  const dewIdx = new Int32Array(40), dewPh = new Float32Array(40);
  for (let k = 0; k < 40; k++) { dewIdx[k] = outer[rnd() * outer.length | 0]; dewPh[k] = rnd() * 30; }
  const glit = new Float32Array(700 * 5).map(() => rnd());
  // atlas de glifos 9×14
  const POOLS = ['1il!;:', 'rtfjcvxz=+', 'aeoun0{}[]<>', '08B$#&%Q'], CHARS = ' .,:~+*^01|/\\-_#()x' + POOLS.join(''), AT = {};
  for (let i = 0; i < CHARS.length; i++) if (!(CHARS[i] in AT)) AT[CHARS[i]] = i;
  const FILL = POOLS.map(p => { const a = []; for (let k = 0; k < 12; k++) a.push(AT[p[k % p.length]]); return a; });
  const ac = document.createElement('canvas'); ac.width = 9; ac.height = 14;
  const ax = ac.getContext('2d', { willReadFrequently: true }); ax.font = MONO; ax.textAlign = 'center'; ax.textBaseline = 'middle'; ax.fillStyle = '#fff';
  const atlas = new Uint8Array(CHARS.length * 126);
  for (let i = 1; i < CHARS.length; i++) { ax.clearRect(0, 0, 9, 14); ax.fillText(CHARS[i], 4.5, 7.5); const d = ax.getImageData(0, 0, 9, 14).data; for (let k = 0; k < 126; k++) atlas[i * 126 + k] = d[k * 4 + 3]; }
  const Lf = Math.hypot(1.8, 4), fy = -1.8 / Lf, fz = -4 / Lf, b = curve(0), ry = b[1] - 1.75, rz = b[2] - 4, vz = ry * fy + rz * fz, vy = ry * -fz + rz * fy;
  const n = KD.length, G = COLS * ROWS;
  return {
    n, petal0, P: new Float32Array(P), N: new Float32Array(N), KD: new Uint8Array(KD), PT: new Int16Array(PT), OR: new Float32Array(OR), LO: new Float32Array(LO), PJ: new Float32Array(PJ), DS: new Float32Array(DS),
    dewIdx, dewPh, dewF: new Float32Array(n), glit, AT, FILL, atlas, fy, fz,
    // ancla (base del tallo) dentro del sprite, en px
    ax: ((0.5 + b[0] / vz * 1.45) * COLS - C0) * 9, ay: (0.5 - vy / vz * 1.45 * ASP) * ROWS * 14,
    gPart: new Int16Array(G), gDepth: new Float32Array(G), gLum: new Float32Array(G), gTag: new Uint8Array(G), gChr: new Uint8Array(G), gL2: new Float32Array(G),
    COL: [[70, 214, 96], [52, 196, 84], [80, 206, 100], [255, 34, 64], [255, 120, 146], [255, 255, 255], [255, 176, 204], [188, 220, 255], [255, 214, 150]]
  };
}

/**
 * Dibuja una variante de la rosa en su textura.
 * @param ro rosa de buildRose()
 * @param gl contexto WebGL2
 * @param v  variante { tex, buf, tOff, yaw0, delay }
 * @param tl tiempo de la línea de tiempo (para la animación de entrada)
 * @param tc reloj continuo
 */
export function renderRoseFrame(ro, gl, v, tl, tc) {
  const { n, petal0, P, N, KD, PT, OR, LO, PJ, DS, dewF, AT, FILL, atlas, fy, fz, gPart, gDepth, gLum, gTag, gChr, gL2 } = ro;
  const t = tc + v.tOff, ph = (t - 7) * 0.35, yaw = v.yaw0 + 0.22 * Math.sin(ph), vel = 0.077 * Math.cos(ph), cs = Math.cos(yaw), sn = Math.sin(yaw);
  const head = tl >= 3.4 ? 99 : (tl - 0.2 - v.delay) / 2.6 * 1.66;
  const nr = (x, y, z) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
  const key = nr(-0.35, 0.85, 0.65), view = [0, -fy, -fz], hk = nr(key[0] + view[0], key[1] + view[1], key[2] + view[2]);
  const rim = nr(Math.cos(t * 0.8), 0.4, Math.sin(t * 0.8)), hr = nr(rim[0] + view[0], rim[1] + view[1], rim[2] + view[2]);
  for (let k = 0; k < 40; k++) dewF[ro.dewIdx[k]] = Math.pow(Math.max(0, Math.sin(t * 3 + ro.dewPh[k])), 8) + 0.001;
  gPart.fill(-1); gDepth.fill(99); gChr.fill(0); gL2.fill(0);
  const tips = [];
  for (let i = 0; i < n; i++) {
    let tip = false;
    if (head < 90) { const o = OR[i], k = (head - o) / (o >= 1 ? 0.09 : 0.05); if (k < 0.886) { if (Math.abs(head - o) < 0.03 && o < 1) tip = true; else continue; } }
    let x = P[i * 3], y = P[i * 3 + 1]; const z = P[i * 3 + 2];
    if (i >= petal0) { const lo = LO[i]; x -= 0.10 * vel * lo; y += (0.010 * Math.sin(t * 2.4 + PJ[i] * 1.7) - 0.006 * Math.abs(vel)) * lo; }
    const X = cs * x + sn * z, Z = -sn * x + cs * z, ry = y - 1.75, rz = Z - 4, vz = ry * fy + rz * fz, vy = ry * -fz + rz * fy;
    const cx = Math.floor((0.5 + X / vz * 1.45) * COLS), cy = Math.floor((0.5 - vy / vz * 1.45 * ASP) * ROWS);
    if (cx < 0 || cx >= COLS || cy < 0 || cy >= ROWS) continue;
    const c = cy * COLS + cx;
    if (tip) { if (!tips.length || cy < tips[1]) { tips[0] = c; tips[1] = cy; } continue; }
    if (vz >= gDepth[c]) continue;
    const nx0 = N[i * 3], ny = N[i * 3 + 1], nz0 = N[i * 3 + 2], nx = cs * nx0 + sn * nz0, nz = -sn * nx0 + cs * nz0;
    const diff = Math.max(0, nx * key[0] + ny * key[1] + nz * key[2]), sk = Math.max(0, nx * hk[0] + ny * hk[1] + nz * hk[2]), sr = Math.max(0, nx * hr[0] + ny * hr[1] + nz * hr[2]);
    let kd = KD[i], sh = (0.62 + 0.60 * diff + (kd >= 3 ? 0.35 : 0.25) * (Math.pow(sk, 24) + 0.7 * Math.pow(sr, 18))) * DS[i];
    const dw = dewF[i]; if (dw > 0) { if (dw > 0.4) kd = 5; sh = Math.max(sh, 0.6 + 0.6 * dw); }
    gDepth[c] = vz; gPart[c] = PT[i]; gLum[c] = sh; gTag[c] = kd;
  }
  for (let k = 0; k < 40; k++) dewF[ro.dewIdx[k]] = 0;
  // contornos + letras de relleno
  const best = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const i = r * COLS + c, pt = gPart[i]; if (pt < 0) continue;
    const dz = gDepth[i]; let gx = 0, gy = 0, edge = false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const rr = r + dy, cc = c + dx, inb = rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS, nb = inb ? gPart[rr * COLS + cc] : -1;
      if (nb < 0 || (nb !== pt && gDepth[rr * COLS + cc] > dz + 0.035)) { gx += dx; gy += dy; if (!dx || !dy) edge = true; }
    }
    const h = (r * 7919 + c * 104729) % 9973, lum = gLum[i]; let ch;
    if (edge) { const ax = Math.abs(gx), ay = Math.abs(gy); ch = ax + ay === 0 ? AT['+'] : ax > 2 * ay ? AT['|'] : ay > 2 * ax ? (gy > 0 ? AT['_'] : AT['-']) : gx * gy > 0 ? AT['/'] : AT['\\']; }
    else ch = FILL[Math.min(3, Math.max(0, Math.floor(lum * 3.2)))][(h + Math.floor(t * 4 + h % 11)) % 12];
    const l2 = edge ? Math.max(0.85, lum) : Math.min(1, Math.max(0.45, 0.45 + 0.55 * lum / 0.9));
    if (gTag[i] === 5) { ch = AT['*']; best.push([l2 + (h % 7) * 0.01, r, c]); }
    gChr[i] = ch; gL2[i] = l2;
  }
  const rays = (cy, cx, reach, st) => {
    const put = (yy, xx, ch, f) => { if (yy >= 0 && yy < ROWS && xx >= 0 && xx < COLS && gL2[yy * COLS + xx] < f) { const j = yy * COLS + xx; gChr[j] = AT[ch]; gL2[j] = f; gTag[j] = 5; } };
    for (let d = 1; d <= reach; d++) {
      const f = (1 - d / (reach + 1)) * st;
      put(cy, cx + 2 * d, '-', f); put(cy, cx - 2 * d, '-', f); put(cy + d, cx, '|', f); put(cy - d, cx, '|', f);
      if (d <= reach >> 1) { put(cy + d, cx + d, '\\', f * 0.7); put(cy - d, cx - d, '\\', f * 0.7); put(cy + d, cx - d, '/', f * 0.7); put(cy - d, cx + d, '/', f * 0.7); }
    }
    gChr[cy * COLS + cx] = AT['*']; gL2[cy * COLS + cx] = 1;
  };
  // polvo brillante
  const g = ro.glit, bright = [], intro = tl < 5.5;
  const mote = (c, fs, kind) => { if (gPart[c] >= 0 || fs <= 0.02) return; gChr[c] = fs > 0.7 ? AT['*'] : fs > 0.35 ? AT['+'] : AT['.']; gL2[c] = Math.min(1, fs); gTag[c] = kind; if (fs > 0.9 && bright.length < 5) bright.push([c, fs]); };
  for (let k = 0; k < 700; k++) {
    const g0 = g[k * 5], g1 = g[k * 5 + 1], g2 = g[k * 5 + 2], g3 = g[k * 5 + 3], g4 = g[k * 5 + 4];
    const a = g0 * TAU + t * (0.05 + 0.08 * g1), r = 0.55 + 1.6 * Math.pow(g2, 0.7), y = -1.1 + 2.3 * g3 + 0.05 * Math.sin(t * 0.6 + g4 * TAU);
    const X = Math.cos(a) * r, Z = Math.sin(a) * r * 0.6 - 0.35, ry = y - 1.75, rz = Z - 4, vz = ry * fy + rz * fz, vy = ry * -fz + rz * fy;
    const cx = Math.floor((0.5 + X / vz * 1.45) * COLS), cy = Math.floor((0.5 - vy / vz * 1.45 * ASP) * ROWS);
    if (cx < C0 || cx >= C0 + GC || cy < 0 || cy >= ROWS) continue;
    let glow = 0.10 + 0.85 * Math.pow(Math.max(0, Math.sin(t * (1.2 + 2.5 * g1) + g4 * 40)), 6);
    if (intro) { const q = Math.min(1, Math.max(0, (tl - 1 - g3 * 3) / 1.5)); glow *= q * q * (3 - 2 * q); }
    mote(cy * COLS + cx, glow, g4 < 0.12 ? 7 : g4 < 0.3 ? 6 : 5);
  }
  if (tips.length) mote(tips[0], 1.2, 5);
  best.sort((a, b) => b[0] - a[0]);
  for (let k = 0; k < Math.min(4, best.length); k++) rays(best[k][1], best[k][2], Math.floor(4 + 6 * (0.5 + 0.5 * Math.sin(t * 7 + k * 1.7))), 1);
  for (const b of bright) rays(b[0] / COLS | 0, b[0] % COLS, Math.floor(2 + 3 * Math.min(b[1], 1.1)), 0.6);
  // rasterizado a RGBA
  const buf = v.buf; buf.fill(0);
  for (let r = 0; r < ROWS; r++) for (let c = C0; c < C0 + GC; c++) {
    const i = r * COLS + c, ch = gChr[i], body = gPart[i] >= 0; if (!ch && !body) continue;
    const col = ro.COL[gTag[i]] || ro.COL[5], l = gL2[i] / 255, R = col[0] * l, G = col[1] * l, B = col[2] * l, a0 = ch * 126;
    for (let py = 0; py < 14; py++) {
      let o = ((r * 14 + py) * ROSE_W + (c - C0) * 9) * 4, a = a0 + py * 9;
      for (let px = 0; px < 9; px++, o += 4, a++) { const al = atlas[a]; if (body) { buf[o] = R * al; buf[o + 1] = G * al; buf[o + 2] = B * al; buf[o + 3] = 255; } else if (al) { buf[o] = R * al; buf[o + 1] = G * al; buf[o + 2] = B * al; buf[o + 3] = al; } }
    }
  }
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, v.tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, ROSE_W, ROSE_H, 0, gl.RGBA, gl.UNSIGNED_BYTE, buf); gl.generateMipmap(gl.TEXTURE_2D);
}
