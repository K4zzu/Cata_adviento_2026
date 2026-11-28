/*
 * Calendario de adviento 3D para Cata — three.js r160.
 * Lo abre el jardín (src/garden/GardenEngine.js) al tocar el corazón.
 * Se carga bajo demanda (import dinámico) para no pesar en la carga inicial.
 */
import * as T from 'three';
import './adviento.css';

var S = null;
var PI = Math.PI, TAU = PI * 2;
var MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,'DejaVu Sans Mono',monospace";
var HAND = "'Caveat','Segoe Script','Bradley Hand',cursive";
var SERIF = "'Cormorant Garamond','Iowan Old Style',Georgia,'Times New Roman',serif";
var KEY = 'cata-adviento-2026';
var GOLD = 2.39996;

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function rnd(a, b) { return a + Math.random() * (b - a); }
var E = {
  lin: function (k) { return k; },
  io: function (k) { return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; },
  out: function (k) { return 1 - Math.pow(1 - k, 3); },
  back: function (k) { var c = 1.70158; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); }
};
function el(tag, cls, txt, parent) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt != null) e.textContent = txt;
  if (parent) parent.appendChild(e);
  return e;
}

/* ---------- memoria (solo en este navegador) ---------- */
function load() {
  try {
    var j = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { opened: j.opened || [], redeemed: j.redeemed || [], muted: !!j.muted };
  } catch (e) { return { opened: [], redeemed: [], muted: false }; }
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S.store)); } catch (e) {} }

/* ---------- fechas ---------- */
function today() {
  if (S.preview) return 99;
  var n = new Date(), y = n.getFullYear();
  if (y > 2026) return 99;
  if (y === 2026 && n.getMonth() === 11) return n.getDate();
  return 0;
}
function daysToStart() { return Math.max(1, Math.ceil((new Date(2026, 11, 1) - new Date()) / 864e5)); }
function dayData(d) {
  var a = S.data.dias || [];
  for (var i = 0; i < a.length; i++) if (a[i].d === d) return a[i];
  return { d: d, obj: 'corazon', titulo: 'Día ' + d, texto: '' };
}
function isOpen(d) { return S.store.opened.indexOf(d) >= 0; }


/* ---------- sonido (todo sintetizado) ---------- */
var CUMPLE = [[67, .75], [67, .25], [69, 1], [67, 1], [72, 1], [71, 2], [67, .75], [67, .25], [69, 1], [67, 1], [74, 1], [72, 2], [67, .75], [67, .25], [79, 1], [76, 1], [72, 1], [71, 1], [69, 2], [77, .75], [77, .25], [76, 1], [72, 1], [74, 1], [72, 3]];
var CAJITA = [[76, 1], [79, 1], [84, 1], [83, 1], [79, 1], [76, 1], [81, 1], [84, 1], [88, 1], [86, 3], [84, 1], [81, 1], [77, 1], [76, 1], [79, 1], [84, 1], [86, 1], [83, 1], [79, 1], [84, 3]];
function makeSound(ctx, muted) {
  if (!ctx) return new Proxy({}, { get: function () { return function () { return 0; }; } });
  var o = { muted: muted };
  var master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9;
  var comp = ctx.createDynamicsCompressor(); master.connect(comp); comp.connect(ctx.destination);
  var dry = ctx.createGain(); dry.connect(master);
  var wet = ctx.createGain(); wet.gain.value = 0.3;
  var dl = ctx.createDelay(1); dl.delayTime.value = 0.31;
  var fb = ctx.createGain(); fb.gain.value = 0.34;
  var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
  dry.connect(wet); wet.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(master);
  var cv = ctx.createConvolver(), ib = ctx.createBuffer(2, Math.max(1, Math.floor(ctx.sampleRate * 2.4)), ctx.sampleRate);
  for (var c2 = 0; c2 < 2; c2++) { var idt = ib.getChannelData(c2); for (var q = 0; q < idt.length; q++) idt[q] = (Math.random() * 2 - 1) * Math.pow(1 - q / idt.length, 2.6); }
  cv.buffer = ib; var rv = ctx.createGain(); rv.gain.value = 0.4; dry.connect(cv); cv.connect(rv); rv.connect(master);
  var mus = ctx.createGain(); mus.gain.value = 0.55; mus.connect(dry);
  var mel = ctx.createGain(); mel.connect(dry);
  var nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), nd = nb.getChannelData(0);
  for (var i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  function now() { return ctx.currentTime + 0.02; }
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  o.tone = function (f, t0, dur, vol, type, dest, att, f1) {
    var os = ctx.createOscillator(), g = ctx.createGain();
    os.type = type || 'sine'; os.frequency.setValueAtTime(f, t0);
    if (f1) os.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + (att || 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    os.connect(g); g.connect(dest || dry); os.start(t0); os.stop(t0 + dur + 0.05);
  };
  o.bell = function (f, t0, vol, dur, dest) {
    dur = dur || 1.4;
    o.tone(f, t0, dur, vol, 'sine', dest);
    o.tone(f * 2, t0, dur * 0.5, vol * 0.35, 'sine', dest);
    o.tone(f * 3.01, t0, dur * 0.25, vol * 0.15, 'sine', dest);
  };
  o.noise = function (t0, dur, vol, f0, f1, type, q) {
    var src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = nb; src.loop = true; fl.type = type || 'bandpass'; fl.Q.value = q || 1;
    fl.frequency.setValueAtTime(f0, t0); if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + Math.min(0.05, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(fl); fl.connect(g); g.connect(dry); src.start(t0, Math.random()); src.stop(t0 + dur + 0.05);
  };
  o.tap = function () { o.bell(rnd(820, 990), now(), 0.1, 0.5); };
  o.note = function (i) { var sc = [0, 2, 4, 7, 9]; o.bell(hz(60 + sc[i % 5] + 12 * ((i / 5) | 0)), now(), 0.1, 0.9); };
  o.locked = function () { var t = now(); o.tone(196, t, 0.2, 0.2, 'triangle'); o.tone(155.6, t + 0.13, 0.32, 0.2, 'triangle'); o.noise(t, 0.12, 0.2, 180, 90, 'lowpass'); };
  o.whoosh = function () { o.noise(now(), 0.9, 0.22, 250, 3200, 'bandpass', 1.4); };
  o.rattle = function () { var t = now(); for (var k = 0; k < 5; k++) o.noise(t + k * 0.045 + Math.random() * 0.02, 0.04, 0.18, 2500 + Math.random() * 2500, 0, 'bandpass', 4); };
  o.pop = function () { var t = now(), ch = [523.3, 659.3, 784, 1046.5, 1318.5]; o.tone(520, t, 0.3, 0.4, 'sine', null, 0.005, 70); o.tone(90, t, 0.5, 0.35, 'sine', null, 0.005, 40); o.noise(t, 0.25, 0.35, 900, 6000, 'bandpass', 0.7); for (var k = 0; k < ch.length; k++) o.bell(ch[k], t + 0.03, 0.07, 2.4); };
  o.scratch = function () { o.noise(now(), 0.07, 0.03, 2800 + Math.random() * 2200, 0, 'bandpass', 2.5); };
  o.unroll = function () { var t = now(); o.noise(t, 1.0, 0.1, 400, 1800, 'bandpass', 1.2); o.tone(140, t + 0.85, 0.2, 0.12, 'sine', null, 0.005, 70); };
  o.stamp = function () { var t = now(); o.tone(160, t, 0.18, 0.4, 'sine', null, 0.004, 55); o.noise(t, 0.08, 0.25, 300, 100, 'lowpass'); };
  o.sparkle = function () { var t = now(), f = [1046.5, 1318.5, 1568, 2093, 2637, 3136]; for (var k = 0; k < f.length; k++) o.bell(f[k], t + 0.05 + k * 0.075, 0.09, 1.2); };
  o.rise = function () { var t = now(), f = [261.6, 329.6, 392, 523.3, 659.3, 784, 1046.5]; for (var k = 0; k < f.length; k++) o.bell(f[k], t + 0.2 + k * 0.13, 0.07, 1.6); };
  o.ignite = function (i) { var t = now(); o.noise(t, 0.3, 0.12, 2500, 7000, 'bandpass', 1); o.bell(hz(69 + [0, 2, 4, 7, 9, 12, 16][i % 7]), t + 0.05, 0.12, 2); };
  o.boom = function () { var t = now(); o.tone(130, t, 0.6, 0.3, 'sine', null, 0.005, 38); o.noise(t, 0.5, 0.22, 500, 120, 'lowpass'); for (var k = 0; k < 7; k++) o.noise(t + 0.3 + Math.random() * 0.6, 0.03, 0.07, 4000 + Math.random() * 3000, 0, 'bandpass', 5); };
  o.meow = function () { var t = now(); o.tone(560, t, 0.22, 0.16, 'triangle', null, 0.03, 820); o.tone(820, t + 0.2, 0.4, 0.16, 'triangle', null, 0.01, 430); };
  o.fanfare = function () { var t = now(), f = [523.3, 659.3, 784, 1046.5, 784, 1046.5, 1318.5, 1568]; for (var k = 0; k < f.length; k++) { o.bell(f[k], t + k * 0.11, 0.13, 1.5); o.tone(f[k] / 2, t + k * 0.11, 0.5, 0.06, 'triangle'); } };
  var blow = null;
  o.blow = function (on) {
    if (on && !blow) {
      var src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = nb; src.loop = true; fl.type = 'bandpass'; fl.frequency.value = 700; fl.Q.value = 0.6;
      g.gain.value = 0.0001; g.gain.setTargetAtTime(0.4, ctx.currentTime, 0.08);
      src.connect(fl); fl.connect(g); g.connect(dry); src.start();
      blow = { src: src, g: g };
    } else if (!on && blow) {
      var b = blow; blow = null;
      b.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.06);
      try { b.src.stop(ctx.currentTime + 0.4); } catch (e) {}
    }
  };
  o.melody = function (notes, bpm, up) {
    var t = now() + 0.1, beat = 60 / bpm;
    mel.gain.cancelScheduledValues(ctx.currentTime); mel.gain.setTargetAtTime(1, ctx.currentTime, 0.01);
    for (var k = 0; k < notes.length; k++) {
      var f = hz(notes[k][0] + (up || 0)), d = notes[k][1] * beat;
      o.bell(f, t, 0.15, Math.max(0.9, d * 1.6), mel);
      o.tone(f / 2, t, d * 1.1, 0.05, 'triangle', mel, 0.02);
      t += d;
    }
    return t - ctx.currentTime;
  };
  o.stopMelody = function () { mel.gain.cancelScheduledValues(ctx.currentTime); mel.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.12); };
  o.duck = function (v) { mus.gain.setTargetAtTime(v, ctx.currentTime, 0.4); };
  var CH = [[220, 261.63, 329.63, 392], [174.61, 220, 261.63, 349.23], [130.81, 196, 261.63, 329.63], [196, 246.94, 293.66, 392]];
  var ambT = null;
  o.startAmb = function () {
    if (ambT) return;
    var step = 0, next = ctx.currentTime + 0.3;
    ambT = setInterval(function () {
      if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
      while (next < ctx.currentTime + 0.6) {
        var ch = CH[(step >> 4) % 4], s = step % 16;
        if (s === 0) { o.tone(ch[0] / 2, next, 5.4, 0.1, 'sine', mus, 0.6); o.tone(ch[2] / 2, next, 5.4, 0.05, 'sine', mus, 0.8); }
        if (Math.random() < (s % 2 === 0 ? 0.7 : 0.18)) o.bell(ch[(Math.random() * 4) | 0] * (Math.random() < 0.5 ? 2 : 4), next, 0.045, 1.8, mus);
        step++; next += 0.34;
      }
    }, 200);
  };
  o.stopAmb = function () { clearInterval(ambT); ambT = null; };
  // canción real (<audio>) pasando por el mismo master: respeta el botón de sonido
  o.track = function (el) { var src = ctx.createMediaElementSource(el), g = ctx.createGain(); src.connect(g); g.connect(master); return g; };
  o.time = function () { return ctx.currentTime; };
  o.setMuted = function (m) { o.muted = m; master.gain.setTargetAtTime(m ? 0 : 0.9, ctx.currentTime, 0.05); };
  o.resume = function () { if (ctx.state !== 'running') { try { ctx.resume(); } catch (e) {} } };
  return o;
}

/* ---------- utilidades 3D ---------- */
function std(color, o) {
  o = o || {};
  return new T.MeshStandardMaterial({
    color: color, metalness: o.m == null ? 0.9 : o.m, roughness: o.r == null ? 0.22 : o.r,
    emissive: o.e || 0x000000, emissiveIntensity: o.ei == null ? 1 : o.ei, flatShading: !!o.flat
  });
}
function basic(color, o) { o = o || {}; o.color = color; return new T.MeshBasicMaterial(o); }
function mesh(geo, mat, x, y, z, parent) {
  var m = new T.Mesh(geo, mat);
  m.position.set(x || 0, y || 0, z || 0);
  if (parent) parent.add(m);
  return m;
}
function glow(color, sx, sy, op) {
  var s = new T.Sprite(new T.SpriteMaterial({ map: S.glowTex, color: color, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: op == null ? 1 : op }));
  s.scale.set(sx, sy || sx, 1);
  return s;
}
function canvasTex(w, h, draw) {
  var c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  return t;
}
var WK = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
function numTex(txt, color, wk) {
  return canvasTex(128, 128, function (x) {
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = color;
    if (wk) { x.font = 'bold 24px ' + MONO; x.globalAlpha = 0.85; x.fillText(wk, 64, 20); x.globalAlpha = 1; }
    x.font = 'bold ' + (wk ? 66 : 70) + 'px ' + MONO;
    x.shadowColor = color; x.shadowBlur = 14; x.fillText(String(txt), 64, wk ? 78 : 68);
  });
}
function textSprite(txt, color, font, scale) {
  var t = canvasTex(256, 128, function (x) {
    x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = color; x.shadowBlur = 12; x.fillStyle = color; x.fillText(txt, 128, 66);
  });
  var s = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  s.scale.set(scale, scale / 2, 1);
  return s;
}
function loadTex(url, mat) {
  new T.TextureLoader().load((S.base || '') + url, function (tx) {
    tx.colorSpace = T.SRGBColorSpace;
    var a = tx.image.width / tx.image.height;
    if (a > 1) { tx.repeat.set(1 / a, 1); tx.offset.set((1 - 1 / a) / 2, 0); }
    else { tx.repeat.set(1, a); tx.offset.set(0, (1 - a) * 0.7); }
    mat.map = tx; mat.color.set(0xffffff); mat.needsUpdate = true;
  });
}
function heartGeo(depth) {
  var s = new T.Shape();
  s.moveTo(25, 25); s.bezierCurveTo(25, 25, 20, 0, 0, 0); s.bezierCurveTo(-30, 0, -30, 35, -30, 35);
  s.bezierCurveTo(-30, 55, -10, 77, 25, 95); s.bezierCurveTo(60, 77, 80, 55, 80, 35);
  s.bezierCurveTo(80, 35, 80, 0, 50, 0); s.bezierCurveTo(35, 0, 25, 25, 25, 25);
  var g = new T.ExtrudeGeometry(s, { depth: depth || 22, bevelEnabled: true, bevelThickness: 6, bevelSize: 5, bevelSegments: 4, curveSegments: 16 });
  g.center(); g.rotateZ(PI); g.scale(0.01, 0.01, 0.01);
  return g;
}
function starGeo(R, r, depth) {
  var s = new T.Shape();
  for (var i = 0; i < 10; i++) {
    var a = PI / 2 + i * PI / 5, q = i % 2 ? r : R, x = Math.cos(a) * q, y = Math.sin(a) * q;
    if (i) s.lineTo(x, y); else s.moveTo(x, y);
  }
  s.closePath();
  var g = new T.ExtrudeGeometry(s, { depth: depth, bevelEnabled: true, bevelThickness: depth * 0.6, bevelSize: R * 0.06, bevelSegments: 2 });
  g.center();
  return g;
}
function dispose(obj) {
  obj.traverse(function (n) {
    if (n.geometry) n.geometry.dispose();
    var ms = n.material ? (Array.isArray(n.material) ? n.material : [n.material]) : [];
    for (var i = 0; i < ms.length; i++) { if (ms[i].map && ms[i].map !== S.glowTex && ms[i].map !== S.rayTex && !(S.wrap && S.wrap.indexOf(ms[i].map) >= 0)) ms[i].map.dispose(); if (ms[i].bumpMap && ms[i].bumpMap !== ms[i].map) ms[i].bumpMap.dispose(); ms[i].dispose(); }
  });
}
function flame(parent, x, y, z, sc, lit) {
  var a = glow(0xff9a2e, sc, sc * 1.7, 0.95), b = glow(0xfff3c4, sc * 0.45, sc * 0.8, 1);
  a.position.set(x, y + sc * 0.5, z); b.position.set(x, y + sc * 0.32, z);
  a.visible = b.visible = !!lit;
  parent.add(a); parent.add(b);
  var f = { a: a, b: b, sc: sc, lit: !!lit, ph: Math.random() * 9, x: x, y: y, z: z };
  S.flames.push(f);
  return f;
}

/* ---------- partículas ---------- */
function burst(o) {
  var n = o.n, pos = new Float32Array(n * 3), vel = new Float32Array(n * 3), col = new Float32Array(n * 3), c = new T.Color();
  var bx = o.box || [0, 0, 0];
  for (var i = 0; i < n; i++) {
    var th = Math.random() * TAU, ph = Math.acos(rnd(-1, 1)), sp = o.speed * rnd(0.3, 1);
    pos[i * 3] = o.pos.x + rnd(-bx[0], bx[0]); pos[i * 3 + 1] = o.pos.y + rnd(-bx[1], bx[1]); pos[i * 3 + 2] = o.pos.z + rnd(-bx[2], bx[2]);
    vel[i * 3] = Math.sin(ph) * Math.cos(th) * sp; vel[i * 3 + 1] = Math.cos(ph) * sp + (o.up || 0) * rnd(0.6, 1.2); vel[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * sp;
    c.set(o.colors[i % o.colors.length]); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  var geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.BufferAttribute(col, 3));
  var mat = new T.PointsMaterial({ size: o.size || 0.08, map: S.glowTex, vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false });
  var pts = new T.Points(geo, mat); pts.frustumCulled = false; S.scene.add(pts);
  S.parts.push({ pts: pts, pos: pos, vel: vel, age: 0, life: o.life || 1.5, grav: o.grav == null ? -2 : o.grav, drag: o.drag == null ? 0.8 : o.drag, sway: o.sway || 0 });
}
function tickParts(dt) {
  for (var j = S.parts.length - 1; j >= 0; j--) {
    var p = S.parts[j]; p.age += dt;
    var d = Math.max(0, 1 - p.drag * dt), n = p.pos.length;
    for (var i = 0; i < n; i += 3) {
      p.vel[i] *= d; p.vel[i + 1] = p.vel[i + 1] * d + p.grav * dt; p.vel[i + 2] *= d;
      p.pos[i] += p.vel[i] * dt + (p.sway ? Math.sin(S.t * 1.3 + i) * p.sway * dt : 0);
      p.pos[i + 1] += p.vel[i + 1] * dt; p.pos[i + 2] += p.vel[i + 2] * dt;
    }
    p.pts.geometry.attributes.position.needsUpdate = true;
    p.pts.material.opacity = clamp((p.life - p.age) / (p.life * 0.4), 0, 1);
    if (p.age >= p.life) { S.scene.remove(p.pts); p.pts.geometry.dispose(); p.pts.material.dispose(); S.parts.splice(j, 1); }
  }
}
function clearParts() {
  for (var j = 0; j < S.parts.length; j++) { var p = S.parts[j]; S.scene.remove(p.pts); p.pts.geometry.dispose(); p.pts.material.dispose(); }
  S.parts = [];
}
var FW = [[0xff7ab6, 0xffffff], [0xffd766, 0xfff1d0], [0x3de0a0, 0xffffff], [0xff2d6a, 0xffb3d1], [0x9ad0ff, 0xffffff]];
function firework() {
  var p = new T.Vector3(rnd(-2, 2), rnd(1.6, 4.8), S.D - rnd(11, 14.5));
  burst({ pos: p, n: 150, speed: rnd(2.6, 4.2), life: 1.8, grav: -1.1, drag: 0.9, size: 0.34, colors: FW[(Math.random() * FW.length) | 0] });
  S.snd.boom();
}
function confetti() {
  burst({ pos: new T.Vector3(0, 3.9, S.D - 7.5), box: [2.2, 0.8, 1.5], n: 240, speed: 0.9, life: 7, grav: -0.9, drag: 1.1, size: 0.17, sway: 0.5, colors: [0xff7ab6, 0xffffff, 0x3de0a0, 0xffd766, 0xff2d6a] });
}
function lanterns() {
  burst({ pos: new T.Vector3(0, -3.2, S.D - 11), box: [3.6, 2.2, 3], n: 54, speed: 0.12, up: 0.55, life: 17, grav: 0, drag: 0, size: 0.55, sway: 0.25, colors: [0xffb347, 0xff8a2e, 0xffd9a0] });
}

/* ---------- los regalos (objetos 3D) ---------- */
var B = {
  corazon: function (day) {
    var g = new T.Group(), gold = day.d === 23;
    var h = mesh(heartGeo(26), std(gold ? 0xffc94d : 0xff4d94, { m: 1, r: 0.12, e: gold ? 0x4a3000 : 0x5a0828 }), 0, 0, 0, g);
    var gl = glow(gold ? 0xffb347 : 0xff2d7a, 3.4, 3.4, 0.5); gl.position.z = -0.5; g.add(gl);
    g.userData.tick = function (t) {
      var b = Math.pow(Math.max(0, Math.sin(t * 5.2)), 8) * 0.09 + Math.pow(Math.max(0, Math.sin(t * 5.2 - 0.9)), 8) * 0.05;
      h.scale.setScalar(1.25 * (1 + b));
    };
    return g;
  },
  cupon: function (day) {
    var g = new T.Group();
    var tx = canvasTex(512, 240, function (x, w, h) {
      var gr = x.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#ff8cc0'); gr.addColorStop(1, '#c2185b');
      x.fillStyle = gr; x.fillRect(0, 0, w, h);
      x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 4; x.setLineDash([14, 10]); x.strokeRect(14, 14, w - 28, h - 28);
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = 'bold 26px ' + MONO; x.fillText('V A L E   P O R', w / 2, 62);
      x.font = 'italic 600 44px ' + SERIF;
      var words = String(day.cupon || day.titulo || '').split(' '), lines = [''], k;
      for (k = 0; k < words.length; k++) {
        var tr = lines[lines.length - 1] ? lines[lines.length - 1] + ' ' + words[k] : words[k];
        if (x.measureText(tr).width > w - 80 && lines[lines.length - 1]) lines.push(words[k]); else lines[lines.length - 1] = tr;
      }
      for (k = 0; k < lines.length && k < 2; k++) x.fillText(lines[k], w / 2, 126 + k * 48 - (Math.min(2, lines.length) - 1) * 14);
      x.font = '20px ' + MONO; x.fillText('♥ C & J ♥', w / 2, 212);
    });
    var side = std(0xffd0e6, { m: 0.3, r: 0.5 }), face = new T.MeshStandardMaterial({ map: tx, metalness: 0.35, roughness: 0.35 });
    mesh(new T.BoxGeometry(1.7, 0.8, 0.03), [side, side, side, side, face, face], 0, 0, 0, g);
    g.rotation.z = 0.12;
    g.userData.tick = function (t) { g.rotation.x = Math.sin(t * 1.4) * 0.18; };
    return g;
  },
  velas: function () {
    var g = new T.Group(), cols = [0xffd9ea, 0xfff1d0, 0xff9cc8, 0xffffff, 0xffc58a, 0xff7ab6, 0xfff1d0];
    mesh(new T.CylinderGeometry(1.0, 1.05, 0.07, 48), std(0x3a1a2c, { m: 0.9, r: 0.2 }), 0, -0.55, 0, g);
    S.candleHits = [];
    for (var i = 0; i < 7; i++) {
      var x = -0.78 + i * 0.26, z = 0.25 - Math.abs(i - 3) * 0.1, h = 0.42 + ((i * 7) % 4) * 0.09;
      mesh(new T.CylinderGeometry(0.075, 0.08, h, 16), std(cols[i], { m: 0.05, r: 0.55, e: 0x221018 }), x, -0.515 + h / 2, z, g);
      mesh(new T.CylinderGeometry(0.008, 0.008, 0.05, 6), basic(0x222222), x, -0.515 + h + 0.025, z, g);
      flame(g, x, -0.515 + h + 0.03, z, 0.2, false);
      var hit = mesh(new T.SphereGeometry(0.17, 8, 6), basic(0xffffff, { visible: false }), x, -0.515 + h, z, g);
      hit.userData.i = i; S.candleHits.push(hit);
    }
    g.position.y = 0.15; g.rotation.x = 0.18; g.scale.setScalar(0.84);
    return g;
  },
  torta: function () {
    var g = new T.Group(), wh = std(0xffffff, { m: 0.05, r: 0.45 });
    mesh(new T.CylinderGeometry(1.0, 1.0, 0.05, 48), std(0xe8ecf2, { m: 1, r: 0.1 }), 0, -0.62, 0, g);
    mesh(new T.CylinderGeometry(0.8, 0.8, 0.48, 48), std(0xffd9ea, { m: 0.05, r: 0.5 }), 0, -0.355, 0, g);
    var r1 = mesh(new T.TorusGeometry(0.8, 0.06, 10, 48), wh, 0, -0.115, 0, g); r1.rotation.x = PI / 2;
    for (var k = 0; k < 14; k++) {
      var a = k / 14 * TAU, dr = mesh(new T.SphereGeometry(0.07, 8, 8), wh, Math.cos(a) * 0.81, -0.2 - (k % 3) * 0.035, Math.sin(a) * 0.81, g);
      dr.scale.set(1, 1.4 + (k % 3) * 0.5, 0.7);
    }
    mesh(new T.CylinderGeometry(0.5, 0.5, 0.38, 40), std(0xff8fc0, { m: 0.05, r: 0.5 }), 0, 0.075, 0, g);
    var r2 = mesh(new T.TorusGeometry(0.5, 0.05, 10, 40), wh, 0, 0.265, 0, g); r2.rotation.x = PI / 2;
    var em = mesh(heartGeo(16), std(0x1fd08a, { m: 0.7, r: 0.08, e: 0x0a6a40 }), 0, 0.5, 0, g); em.scale.setScalar(0.3);
    var cc = [0xffffff, 0xff7ab6, 0x3de0a0];
    function ring(n, r, y) {
      for (var i = 0; i < n; i++) {
        var a2 = i / n * TAU + 0.2, x = Math.cos(a2) * r, z = Math.sin(a2) * r;
        mesh(new T.CylinderGeometry(0.022, 0.022, 0.2, 8), std(cc[i % 3], { m: 0.1, r: 0.5, e: 0x1a0c14 }), x, y + 0.1, z, g);
        flame(g, x, y + 0.2, z, 0.12, true);
      }
    }
    ring(16, 0.65, -0.115); ring(10, 0.36, 0.265);
    g.scale.setScalar(0.82); g.rotation.x = 0.22;
    g.userData.tick = function (t) { em.rotation.y = t * 1.5; };
    return g;
  },
  estrella: function (day) {
    var g = new T.Group();
    var st = mesh(starGeo(0.66, 0.3, 0.12), std(0xffd766, { m: 1, r: 0.1, e: 0x6a4a00 }), 0, 0, 0, g);
    var gl = glow(0xffc94d, 4, 4, 0.55); gl.position.z = -0.5; g.add(gl);
    if (day.final) { var gl2 = glow(0xff7ab6, 6, 6, 0.3); gl2.position.z = -0.8; g.add(gl2); }
    g.userData.tick = function (t) { st.rotation.z = Math.sin(t * 0.9) * 0.2; gl.material.opacity = 0.45 + 0.15 * Math.sin(t * 3); };
    return g;
  },
  llave: function () {
    var g = new T.Group(), gd = std(0xffd766, { m: 1, r: 0.1, e: 0x3a2800 });
    var h = mesh(heartGeo(14), gd, 0, 0.55, 0, g); h.scale.setScalar(0.6);
    mesh(new T.CylinderGeometry(0.05, 0.05, 1.1, 12), gd, 0, -0.2, 0, g);
    mesh(new T.BoxGeometry(0.22, 0.09, 0.07), gd, 0.13, -0.68, 0, g);
    mesh(new T.BoxGeometry(0.16, 0.09, 0.07), gd, 0.1, -0.5, 0, g);
    var gl = glow(0xffc94d, 3, 3, 0.35); gl.position.z = -0.5; g.add(gl);
    g.rotation.z = 0.45;
    return g;
  }
};

/* ---------- texturas procedurales ---------- */
function repTex(t, rx, ry) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx || 1, ry || 1); return t; }
function woodTex() {
  return repTex(canvasTex(256, 256, function (x, w, h) {
    var g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#8a5428'); g.addColorStop(0.5, '#a0652f'); g.addColorStop(1, '#7c4a22');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (var i = 0; i < 110; i++) {
      var y = Math.random() * h;
      x.strokeStyle = 'rgba(' + ((40 + Math.random() * 40) | 0) + ',' + ((18 + Math.random() * 20) | 0) + ',6,' + (0.1 + Math.random() * 0.28) + ')';
      x.lineWidth = 0.5 + Math.random() * 1.8; x.beginPath(); x.moveTo(0, y);
      for (var k = 1; k <= 8; k++) x.lineTo(k * w / 8, y + Math.sin(k * 1.3 + i) * 3 + rnd(-1.2, 1.2));
      x.stroke();
    }
    for (var n = 0; n < 2; n++) {
      var kx = rnd(40, 216), ky = rnd(40, 216);
      for (var r = 12; r > 1; r -= 2.5) { x.strokeStyle = 'rgba(50,24,8,' + (0.5 - r * 0.03) + ')'; x.lineWidth = 1; x.beginPath(); x.ellipse(kx, ky, r * 1.6, r, 0, 0, TAU); x.stroke(); }
    }
  }));
}
function wickerTex() {
  return repTex(canvasTex(128, 128, function (x, w, h) {
    x.fillStyle = '#6b422c'; x.fillRect(0, 0, w, h);
    for (var i = 0; i < 260; i++) {
      var y = Math.random() * h, x0 = Math.random() * w, len = rnd(18, 60), c = (110 + Math.random() * 70) | 0;
      x.strokeStyle = 'rgba(' + c + ',' + ((c * 0.62) | 0) + ',' + ((c * 0.42) | 0) + ',' + rnd(0.5, 0.95) + ')';
      x.lineWidth = rnd(1.2, 3); x.beginPath(); x.moveTo(x0, y); x.quadraticCurveTo(x0 + len / 2, y + rnd(-5, 5), x0 + len, y + rnd(-3, 3)); x.stroke();
    }
  }), 3, 2);
}
function moonTex() {
  return canvasTex(512, 256, function (x, w, h) {
    x.fillStyle = '#d9d2c2'; x.fillRect(0, 0, w, h);
    var i, cx, cy, r, g;
    for (i = 0; i < 40; i++) { cx = Math.random() * w; cy = Math.random() * h; r = rnd(20, 70); g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, 'rgba(120,112,100,' + rnd(0.15, 0.4) + ')'); g.addColorStop(1, 'rgba(120,112,100,0)'); x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2); }
    for (i = 0; i < 70; i++) {
      cx = Math.random() * w; cy = rnd(20, h - 20); r = rnd(2, 13);
      x.fillStyle = 'rgba(96,88,78,' + rnd(0.35, 0.7) + ')'; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill();
      x.strokeStyle = 'rgba(255,250,238,.75)'; x.lineWidth = 1.2; x.beginPath(); x.arc(cx, cy, r, PI * 0.9, PI * 1.9); x.stroke();
    }
  });
}
function paperTex() {
  return canvasTex(256, 256, function (x, w, h) {
    x.fillStyle = '#f4e6c8'; x.fillRect(0, 0, w, h);
    for (var i = 0; i < 500; i++) { x.fillStyle = 'rgba(' + (Math.random() < 0.5 ? '150,110,60' : '255,250,235') + ',' + rnd(0.05, 0.18) + ')'; x.fillRect(Math.random() * w, Math.random() * h, rnd(1, 9), 1); }
  });
}
function rayTex() {
  return canvasTex(256, 256, function (x) {
    x.translate(128, 128);
    for (var i = 0; i < 26; i++) {
      var a = i / 26 * TAU + rnd(-0.06, 0.06), wd = rnd(0.02, 0.09), len = rnd(80, 126);
      var g = x.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len); g.addColorStop(0, 'rgba(255,255,255,' + rnd(0.35, 0.8) + ')'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(a - wd) * len, Math.sin(a - wd) * len); x.lineTo(Math.cos(a + wd) * len, Math.sin(a + wd) * len); x.closePath(); x.fill();
    }
  });
}
function phys(color, o) {
  o = o || {};
  var p = { color: color, metalness: o.m == null ? 0.2 : o.m, roughness: o.r == null ? 0.35 : o.r, clearcoat: o.cc == null ? 1 : o.cc, clearcoatRoughness: 0.06 };
  if (o.map) p.map = o.map;
  if (o.irid) { p.iridescence = 1; p.iridescenceIOR = 1.7; }
  if (o.sheen) { p.sheen = 1; p.sheenColor = new T.Color(o.sheen); p.sheenRoughness = 0.4; }
  if (o.e) p.emissive = new T.Color(o.e);
  return new T.MeshPhysicalMaterial(p);
}
function notes(pos) {
  burst({ pos: pos, n: 14, speed: 0.5, up: 0.9, life: 2.4, grav: 0, drag: 0.3, size: 0.16, sway: 0.5, colors: [0xffd766, 0xffffff, 0xff7ab6] });
}

/* ---------- modelos detallados ---------- */
B.sobre = function () {
  var g = new T.Group(), paper = new T.MeshStandardMaterial({ map: paperTex(), metalness: 0, roughness: 0.85 });
  var edge = std(0xe6d2a8, { m: 0, r: 0.9 }), wax = phys(0xb3122e, { m: 0.1, r: 0.3, e: 0x2a0008 });
  mesh(new T.BoxGeometry(1.5, 1.0, 0.05), paper, 0, 0, 0, g);
  var sh = new T.Shape(); sh.moveTo(-0.75, 0.5); sh.lineTo(0.75, 0.5); sh.lineTo(0, -0.1); sh.closePath();
  var fl = mesh(new T.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: false }), edge, 0, 0, 0.026, g);
  var s2 = new T.Shape(); s2.moveTo(-0.75, -0.5); s2.lineTo(0, 0.02); s2.lineTo(0.75, -0.5); s2.closePath();
  mesh(new T.ExtrudeGeometry(s2, { depth: 0.006, bevelEnabled: false }), std(0xeedcb6, { m: 0, r: 0.9 }), 0, 0, 0.026, g);
  var letter = mesh(new T.BoxGeometry(1.3, 0.5, 0.01), std(0xfffaf0, { m: 0, r: 0.9 }), 0, 0.42, -0.035, g); letter.rotation.z = 0.03;
  var seal = mesh(new T.CylinderGeometry(0.17, 0.19, 0.05, 28), wax, 0, -0.1, 0.06, g); seal.rotation.x = PI / 2;
  for (var i = 0; i < 9; i++) { var a = i / 9 * TAU; var bl = mesh(new T.SphereGeometry(0.05, 8, 6), wax, Math.cos(a) * 0.17, -0.1 + Math.sin(a) * 0.17, 0.05, g); bl.scale.set(1, 1, 0.5); }
  var h = mesh(heartGeo(8), phys(0xd21a3c, { m: 0.2, r: 0.25 }), 0, -0.1, 0.1, g); h.scale.setScalar(0.17);
  g.rotation.x = -0.12; fl.rotation.x = 0;
  return g;
};
B.rosa = function () {
  var g = new T.Group(), red = phys(0xd3122e, { m: 0, r: 0.55, cc: 0.15, sheen: 0xff5a78, e: 0x30000a }), gr = phys(0x2f9a45, { m: 0, r: 0.6, cc: 0.2 });
  var cv = new T.CatmullRomCurve3([new T.Vector3(0.06, -1.25, 0), new T.Vector3(-0.04, -0.8, 0.03), new T.Vector3(0.03, -0.35, -0.02), new T.Vector3(0, 0.12, 0)]);
  mesh(new T.TubeGeometry(cv, 24, 0.028, 8, false), gr, 0, 0, 0, g);
  for (var t = 0; t < 4; t++) { var th = mesh(new T.ConeGeometry(0.015, 0.07, 5), gr, (t % 2 ? 0.04 : -0.04), -1.0 + t * 0.2, 0, g); th.rotation.z = t % 2 ? -1.2 : 1.2; }
  function leaf(x, y, rz) {
    var s = new T.Shape(); s.moveTo(0, 0); s.bezierCurveTo(0.12, 0.08, 0.3, 0.1, 0.42, 0); s.bezierCurveTo(0.3, -0.1, 0.12, -0.08, 0, 0);
    var m = mesh(new T.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false }), gr, x, y, 0, g); m.rotation.set(0.4, 0, rz); return m;
  }
  leaf(0.01, -0.62, 0.45); leaf(-0.02, -0.85, PI - 0.5);
  var head = new T.Group(); head.position.y = 0.2; g.add(head);
  for (var s5 = 0; s5 < 5; s5++) { var sp = new T.Group(); sp.rotation.y = s5 / 5 * TAU; var sm = mesh(new T.ConeGeometry(0.06, 0.26, 4), gr, 0, -0.04, 0.12, sp); sm.rotation.x = 2.2; sm.scale.z = 0.3; head.add(sp); }
  mesh(new T.SphereGeometry(0.12, 14, 12), red, 0, 0.12, 0, head);
  var pg = new T.SphereGeometry(0.25, 16, 12, 0, PI);
  for (var k = 0; k < 24; k++) {
    var ly = (k / 6) | 0, piv = new T.Group(); piv.rotation.y = k * GOLD;
    var p = mesh(pg, red, 0, 0.14 - ly * 0.025, 0.03 + ly * 0.075, piv);
    p.scale.set(0.8 + ly * 0.1, 1.05, 0.35); p.rotation.x = -0.05 + ly * 0.27; p.material.side = T.DoubleSide;
    head.add(piv);
  }
  var gl = glow(0xff2240, 2.4, 2.4, 0.3); gl.position.set(0, 0.3, -0.5); g.add(gl);
  g.userData.tick = function (tt) { g.rotation.z = Math.sin(tt * 1.1) * 0.07; };
  g.userData.spin = true;
  return g;
};
B.casco = function () {
  var g = new T.Group(), R = 0.7;
  function shape(geo, k) {
    var p = geo.attributes.position, i, x, y, z, l, chin, back;
    for (i = 0; i < p.count; i++) {
      x = p.getX(i); y = p.getY(i); z = p.getZ(i); l = Math.sqrt(x * x + y * y + z * z) || 1; x /= l; y /= l; z /= l;
      chin = clamp((-y - 0.02) / 0.45, 0, 1) * clamp(z / 0.55, 0, 1);
      back = clamp(-y / 0.7, 0, 1) * clamp(-z / 0.8, 0, 1);
      var zz = z * (z > 0 ? 1.0 : 1.06) + 0.2 * chin - 0.05 * back, xx = x * 0.8 * (1 - 0.1 * chin), yy = y * 0.9;
      if (y > 0.2 && z > 0.3) zz += 0.03;
      if (yy < -0.64) { yy = -0.64; xx *= 0.97; zz *= 0.97; }
      p.setXYZ(i, xx * k * R, yy * k * R, zz * k * R);
    }
    geo.computeVertexNormals();
    return geo;
  }
  function graphic(kind) {
    return canvasTex(1024, 512, function (x, w, h) {
      x.fillStyle = kind ? '#141418' : '#0b0b10'; x.fillRect(0, 0, w, h);
      function poly(c, pts) { x.fillStyle = c; x.beginPath(); for (var i = 0; i < pts.length; i += 2) { if (i) x.lineTo(pts[i], pts[i + 1]); else x.moveTo(pts[i], pts[i + 1]); } x.closePath(); x.fill(); }
      function side(o, f) {
        poly('#d8ff3a', [o + f * 30, 250, o + f * 190, 170, o + f * 170, 235, o + f * 60, 300]);
        poly('#ff6a1a', [o + f * 20, 330, o + f * 150, 280, o + f * 140, 320, o + f * 40, 372]);
        poly('#37d0c8', [o + f * 150, 300, o + f * 250, 400, o + f * 205, 410, o + f * 130, 345]);
        poly('#f2f2f2', [o + f * 60, 150, o + f * 230, 96, o + f * 222, 124, o + f * 72, 176]);
        poly('#f2f2f2', [o + f * 170, 240, o + f * 260, 210, o + f * 300, 330, o + f * 262, 340]);
      }
      if (!kind) { side(0, 1); side(1024, -1); side(512, 1); side(512, -1); poly('#d8ff3a', [690, 90, 850, 90, 836, 120, 704, 120]); }
      else { poly('#37d0c8', [470, 250, 512, 236, 554, 250, 512, 262]); poly('#2a2a32', [680, 80, 860, 80, 846, 100, 694, 100]); poly('#37d0c8', [0, 236, 50, 250, 0, 262]); poly('#37d0c8', [1024, 236, 974, 250, 1024, 262]); }
    });
  }
  function one(kind, vc, x, y, z, sc) {
    var h = new T.Group(), paint = phys(0xffffff, { map: graphic(kind), m: 0.1, r: kind ? 0.62 : 0.22, cc: kind ? 0.15 : 1 });
    var rub = std(0x060608, { m: 0, r: 0.85 }), trim = std(0x1c1c22, { m: 0.5, r: 0.4 });
    mesh(shape(new T.SphereGeometry(1, 72, 54), 1), paint, 0, 0, 0, h);
    mesh(shape(new T.SphereGeometry(1, 48, 20, PI / 2 - 1.3, 2.6, 0.98, 0.86), 1.008), rub, 0, 0, 0, h);
    mesh(shape(new T.SphereGeometry(1, 56, 20, PI / 2 - 1.22, 2.44, 1.04, 0.72), 1.018), phys(vc, { m: 1, r: 0.02, irid: true, e: 0x0a0414 }), 0, 0, 0, h);
    var base = mesh(new T.TorusGeometry(0.6 * R, 0.045, 10, 44), rub, 0, -0.64 * R, 0.07, h); base.rotation.x = PI / 2; base.scale.set(0.86, 1.3, 1);
    var pad = mesh(new T.CircleGeometry(0.58 * R, 32), rub, 0, -0.645 * R, 0.07, h); pad.rotation.x = PI / 2; pad.scale.set(0.86, 1.3, 1);
    for (var s = -1; s <= 1; s += 2) { var pv = mesh(new T.CylinderGeometry(0.07, 0.08, 0.035, 18), trim, s * 0.545, 0.03, 0.14, h); pv.rotation.z = PI / 2; pv.rotation.y = s * -0.12; }
    for (var v = 0; v < 3; v++) { var cvn = mesh(new T.BoxGeometry(0.2 - v * 0.03, 0.02, 0.03), rub, 0, -0.2 - v * 0.05, 0.738 - v * 0.012, h); cvn.rotation.x = 0.25; }
    for (var tv = -1; tv <= 1; tv += 2) { var top = mesh(new T.BoxGeometry(0.11, 0.03, 0.2), trim, tv * 0.11, 0.6, 0.2, h); top.rotation.set(-0.36, 0, tv * -0.14); }
    var sp = mesh(new T.BoxGeometry(0.36, 0.035, 0.2), trim, 0, 0.37, -0.61, h); sp.rotation.x = 0.85;
    if (!kind) { var com = mesh(new T.BoxGeometry(0.05, 0.15, 0.11), trim, -0.56, -0.2, 0.0, h); mesh(new T.CylinderGeometry(0.007, 0.007, 0.2, 6), trim, 0, 0.16, 0, com); }
    h.position.set(x, y, z); h.scale.setScalar(sc); g.add(h);
    return h;
  }
  one(0, 0x5a7cff, -0.36, 0.06, 0.1, 0.82).rotation.set(0, 0.35, 0.06);
  one(1, 0xff5a2a, 0.5, -0.06, -0.12, 0.7).rotation.set(0.04, -0.3, -0.16);
  g.userData.sway = 0.9;
  return g;
};
B.cajamusical = function () {
  var g = new T.Group(), wt = woodTex(), wood = new T.MeshStandardMaterial({ map: wt, metalness: 0, roughness: 0.5 });
  var dark = new T.MeshStandardMaterial({ map: wt, color: 0x9a7a66, metalness: 0, roughness: 0.6 });
  var brass = std(0xd9a441, { m: 1, r: 0.22 }), steel = std(0xdfe3ea, { m: 1, r: 0.18 }), felt = std(0x7a1028, { m: 0, r: 1 });
  var W = 1.36, H = 0.5, D = 0.92, th = 0.06, y0 = -0.42;
  mesh(new T.BoxGeometry(W, th, D), dark, 0, y0, 0, g);
  mesh(new T.BoxGeometry(W, H, th), wood, 0, y0 + H / 2, D / 2 - th / 2, g); mesh(new T.BoxGeometry(W, H, th), wood, 0, y0 + H / 2, -D / 2 + th / 2, g);
  mesh(new T.BoxGeometry(th, H, D), wood, -W / 2 + th / 2, y0 + H / 2, 0, g); mesh(new T.BoxGeometry(th, H, D), wood, W / 2 - th / 2, y0 + H / 2, 0, g);
  mesh(new T.BoxGeometry(W - 0.1, 0.02, D - 0.1), felt, 0, y0 + 0.045, 0, g);
  mesh(new T.BoxGeometry(W + 0.05, 0.05, D + 0.05), dark, 0, y0 - 0.01, 0, g);
  for (var cx = -1; cx <= 1; cx += 2) for (var cz = -1; cz <= 1; cz += 2) {
    mesh(new T.SphereGeometry(0.05, 10, 8), brass, cx * (W / 2 - 0.08), y0 - 0.06, cz * (D / 2 - 0.08), g);
    mesh(new T.BoxGeometry(0.1, 0.1, 0.1), brass, cx * (W / 2 - 0.035), y0 + H - 0.04, cz * (D / 2 - 0.035), g);
  }
  // tapa abierta con espejo
  var lid = new T.Group(); lid.position.set(0, y0 + H, -D / 2); lid.rotation.x = -1.92; g.add(lid);
  mesh(new T.BoxGeometry(W, 0.06, D), wood, 0, 0.03, D / 2, lid);
  mesh(new T.BoxGeometry(W - 0.22, 0.012, D - 0.22), std(0xf4f6fa, { m: 1, r: 0.03 }), 0, -0.004, D / 2, lid);
  var fr = new T.Shape(); fr.moveTo(-W / 2 + 0.07, -D / 2 + 0.07); fr.lineTo(W / 2 - 0.07, -D / 2 + 0.07); fr.lineTo(W / 2 - 0.07, D / 2 - 0.07); fr.lineTo(-W / 2 + 0.07, D / 2 - 0.07); fr.closePath();
  var ho = new T.Path(); ho.moveTo(-W / 2 + 0.12, -D / 2 + 0.12); ho.lineTo(-W / 2 + 0.12, D / 2 - 0.12); ho.lineTo(W / 2 - 0.12, D / 2 - 0.12); ho.lineTo(W / 2 - 0.12, -D / 2 + 0.12); ho.closePath(); fr.holes.push(ho);
  var frm = mesh(new T.ExtrudeGeometry(fr, { depth: 0.015, bevelEnabled: false }), brass, 0, -0.018, D / 2, lid); frm.rotation.x = PI / 2;
  var ih = mesh(heartGeo(6), brass, 0, 0.065, D / 2, lid); ih.scale.setScalar(0.3); ih.rotation.x = -PI / 2;
  for (var hx = -1; hx <= 1; hx += 2) { var hg = mesh(new T.CylinderGeometry(0.025, 0.025, 0.16, 10), brass, hx * 0.42, y0 + H, -D / 2 - 0.01, g); hg.rotation.z = PI / 2; }
  mesh(new T.BoxGeometry(0.12, 0.14, 0.02), brass, 0, y0 + H - 0.1, D / 2 + 0.005, g);
  mesh(new T.CylinderGeometry(0.02, 0.02, 0.03, 10), dark, 0, y0 + H - 0.12, D / 2 + 0.02, g).rotation.x = PI / 2;
  // mecanismo: cilindro con púas, peine de acero, manivela
  mesh(new T.BoxGeometry(0.8, 0.03, 0.5), brass, 0.18, y0 + 0.07, 0.05, g);
  var drum = mesh(new T.CylinderGeometry(0.1, 0.1, 0.66, 24), brass, 0.18, y0 + 0.2, -0.05, g); drum.rotation.z = PI / 2;
  for (var i = 0; i < 46; i++) { var pa = i * 2.1, pin = mesh(new T.CylinderGeometry(0.008, 0.008, 0.03, 5), steel, Math.cos(pa) * 0.108, -0.31 + (i / 45) * 0.62, Math.sin(pa) * 0.108, drum); pin.rotation.set(0, -pa, PI / 2); }
  for (var e = -1; e <= 1; e += 2) mesh(new T.BoxGeometry(0.03, 0.2, 0.12), brass, 0.18 + e * 0.35, y0 + 0.17, -0.05, g);
  mesh(new T.BoxGeometry(0.66, 0.035, 0.1), steel, 0.18, y0 + 0.11, 0.26, g);
  for (var k = 0; k < 18; k++) { var len = 0.2 - k * 0.006; mesh(new T.BoxGeometry(0.026, 0.008, len), steel, 0.18 - 0.31 + k * 0.0365, y0 + 0.135, 0.21 - len / 2, g); }
  var crank = new T.Group(); crank.position.set(W / 2 + 0.02, y0 + 0.2, -0.05); g.add(crank);
  mesh(new T.CylinderGeometry(0.02, 0.02, 0.2, 8), brass, -0.05, 0, 0, crank).rotation.z = PI / 2;
  mesh(new T.CylinderGeometry(0.018, 0.018, 0.2, 8), brass, 0.05, 0.09, 0, crank);
  var knob = mesh(new T.CylinderGeometry(0.04, 0.045, 0.14, 12), dark, 0.11, 0.18, 0, crank); knob.rotation.z = PI / 2;
  // figura que gira sobre el terciopelo
  var post = new T.Group(); post.position.set(-0.42, y0 + 0.06, 0.05); g.add(post);
  mesh(new T.CylinderGeometry(0.1, 0.12, 0.04, 20), brass, 0, 0.02, 0, post); mesh(new T.CylinderGeometry(0.012, 0.012, 0.3, 8), brass, 0, 0.18, 0, post);
  var hh = mesh(heartGeo(14), phys(0xd21a3c, { m: 0.3, r: 0.2, e: 0x40000c }), 0, 0.42, 0, post); hh.scale.setScalar(0.26);
  var sp = 1;
  g.rotation.x = 0.32; g.position.y = 0.05; g.scale.setScalar(0.88);
  g.userData.tick = function (t, dt) { sp += (1 - sp) * Math.min(1, dt * 0.5); drum.rotation.x += dt * 1.4 * sp; crank.rotation.x += dt * 2.8 * sp; post.rotation.y += dt * 1.8 * sp; hh.position.y = 0.42 + Math.sin(t * 2) * 0.012; };
  g.userData.tap = function () {
    var day = S.cur, c = dayData(day).cancion;
    S.gift.getWorldPosition(S.v3); notes(S.v3.clone());
    if (c && c.audio) {
      // adelanto de la canción real; la completa se escucha en la nota
      if (S.peekOn) return;
      var dur = playPeek(c);
      sp = 5; S.peekOn = true;
      var spin = setInterval(function () { if (S.peekOn) sp = Math.max(sp, 3); else clearInterval(spin); }, 400);
      if (S.special === 'caja' && S.phase === 'wait') {
        S.phase = 'played'; setHint('♪ un adelanto de nuestra canción…');
        after(Math.max(3, dur - 1.6), function () { if (S.cur === day && S.special === 'caja') showCard(day); });
      }
      return;
    }
    sp = 5; S.snd.duck(0.1); var d = S.snd.melody(CAJITA, 132, 0);
    after(d + 0.5, function () { S.snd.duck(S.ambVol); });
    if (S.special === 'caja' && S.phase === 'wait') { S.phase = 'played'; setHint(''); after(3.4, function () { if (S.cur === day && S.special === 'caja') showCard(day); }); }
  };
  return g;
};
B.luna = function () {
  var g = new T.Group(), mt = moonTex();
  var m = mesh(new T.SphereGeometry(0.74, 56, 40), new T.MeshStandardMaterial({ map: mt, bumpMap: mt, bumpScale: 1.6, metalness: 0, roughness: 0.95, emissive: 0x4a4436, emissiveIntensity: 0.5 }), 0, 0, 0, g);
  var gl = glow(0xfff0c0, 4.4, 4.4, 0.42); gl.position.z = -0.7; g.add(gl);
  var orb = new T.Group(); orb.rotation.z = 0.4; g.add(orb);
  var h = mesh(heartGeo(14), phys(0xff4d94, { m: 0.6, r: 0.15, e: 0x5a0828 }), 1.08, 0, 0, orb); h.scale.setScalar(0.2);
  var st = new Float32Array(60 * 3);
  for (var i = 0; i < 60; i++) { var a = Math.random() * TAU, e = rnd(-1, 1), R = rnd(1.1, 1.7); st[i * 3] = Math.cos(a) * Math.cos(e) * R; st[i * 3 + 1] = Math.sin(e) * R; st[i * 3 + 2] = Math.sin(a) * Math.cos(e) * R; }
  var sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(st, 3));
  var stars = new T.Points(sg, new T.PointsMaterial({ size: 0.07, map: S.glowTex, color: 0xfff6d8, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); g.add(stars);
  g.userData.tick = function (t) { orb.rotation.y = t * 1.2; m.rotation.y = t * 0.12; stars.rotation.y = -t * 0.08; stars.material.opacity = 0.7 + 0.3 * Math.sin(t * 3); };
  g.userData.spin = true;
  return g;
};
B.mano = function () {
  var g = new T.Group(), wk = new T.MeshStandardMaterial({ map: wickerTex(), metalness: 0, roughness: 0.95 });
  var slat = new T.MeshStandardMaterial({ map: woodTex(), color: 0xd9c9a8, metalness: 0, roughness: 0.8 });
  mesh(new T.BoxGeometry(1.25, 0.26, 1.05), wk, 0, -0.5, 0, g);
  for (var s = 0; s < 9; s++) { var sl = mesh(new T.CylinderGeometry(0.035, 0.035, 0.95, 8), slat, -0.44 + s * 0.11, -0.345, 0.02, g); sl.rotation.x = PI / 2; }
  function finger(x, z, len, lean, curl, rz) {
    var a = new T.Group(); a.position.set(x, -0.42, z); a.rotation.set(lean, 0, rz || 0); g.add(a);
    mesh(new T.CapsuleGeometry(0.115, len, 6, 14), wk, 0, len / 2 + 0.08, 0, a);
    var b = new T.Group(); b.position.set(0, len + 0.16, 0); b.rotation.x = curl; a.add(b);
    mesh(new T.CapsuleGeometry(0.1, len * 0.7, 6, 14), wk, 0, len * 0.35 + 0.05, 0, b);
  }
  finger(-0.45, -0.52, 0.36, -0.15, 0.55); finger(-0.16, -0.56, 0.44, -0.12, 0.5); finger(0.14, -0.56, 0.42, -0.12, 0.5); finger(0.43, -0.52, 0.32, -0.15, 0.55);
  finger(-0.7, 0.12, 0.3, 0, 0.3, 0.75);
  function person(col, col2, x, hair) {
    var p = new T.Group(); p.position.set(x, -0.31, 0.12); g.add(p);
    mesh(new T.CapsuleGeometry(0.022, 0.13, 4, 8), std(col2, { m: 0, r: 0.8 }), -0.025, 0.09, 0, p); mesh(new T.CapsuleGeometry(0.022, 0.13, 4, 8), std(col2, { m: 0, r: 0.8 }), 0.025, 0.09, 0, p);
    mesh(new T.CapsuleGeometry(0.048, 0.1, 4, 10), std(col, { m: 0, r: 0.7 }), 0, 0.25, 0, p);
    mesh(new T.SphereGeometry(0.045, 12, 10), std(0xe9b990, { m: 0, r: 0.7 }), 0, 0.38, 0, p);
    var hm = mesh(new T.SphereGeometry(0.05, 12, 8, 0, TAU, 0, hair ? 1.9 : 1.2), std(hair ? 0x2a1410 : 0x1c2a44, { m: 0, r: 0.9 }), 0, 0.385, -0.005, p);
    if (hair) hm.scale.set(1.05, 1.5, 1.05), hm.position.y = 0.36;
    var arm = mesh(new T.CapsuleGeometry(0.016, 0.14, 4, 6), std(0xe9b990, { m: 0, r: 0.7 }), x < 0 ? -0.06 : 0.06, 0.38, 0, p); arm.rotation.z = x < 0 ? 0.5 : -0.5;
    return p;
  }
  person(0xc8202f, 0x26324a, -0.06, false); person(0x1f9aa0, 0x4a6ea0, 0.06, true);
  var h = mesh(heartGeo(12), phys(0xff4d94, { m: 0.5, r: 0.15, e: 0x7a0c38 }), 0, 0.42, 0.12, g); h.scale.setScalar(0.18);
  var gl = glow(0xff7ab6, 1.3, 1.3, 0.5); gl.position.set(0, 0.42, 0.12); g.add(gl);
  g.rotation.x = 0.32; g.position.y = 0.12;
  g.userData.tick = function (t) { h.position.y = 0.42 + Math.sin(t * 2.2) * 0.05; h.rotation.y = t * 1.5; gl.position.y = h.position.y; };
  g.userData.spin = true;
  return g;
};

B.polaroid = function (day) {
  var g = new T.Group(), fs = (day.fotos || []).slice(0, 5), n = Math.max(1, fs.length);
  S.grabs = []; S.focus = null;
  for (var i = n - 1; i >= 0; i--) {
    var p = new T.Group(), pm = basic(0x33222b), k = i - (n - 1) / 2;
    var card = mesh(new T.BoxGeometry(1.0, 1.2, 0.03), std(0xffffff, { m: 0, r: 0.7 }), 0, 0, 0, p);
    if (fs[i]) loadTex(fs[i], pm);
    mesh(new T.PlaneGeometry(0.86, 0.86), pm, 0, 0.1, 0.017, p);
    mesh(new T.PlaneGeometry(0.3, 0.1), basic(0xffe8aa, { transparent: true, opacity: 0.8 }), 0, 0.6, 0.018, p).rotation.z = 0.06;
    p.position.set(k * (n > 3 ? 0.34 : 0.42), -Math.abs(k) * 0.06, -Math.abs(k) * 0.09 - i * 0.012);
    p.rotation.z = -k * 0.2; p.scale.setScalar(0.92);
    p.userData.home = { x: p.position.x, y: p.position.y, z: p.position.z, rz: p.rotation.z };
    card.userData.p = p; S.grabs.push(card);
    g.add(p);
  }
  g.userData.sway = 0.3;
  return g;
};
function focusPhoto(p) {
  var old = S.focus, list = [];
  if (old) list.push([old, old.userData.home, 0.92]);
  S.focus = (p && p !== old) ? p : null;
  if (S.focus) list.push([S.focus, { x: 0, y: 0.02, z: 0.9, rz: 0 }, 1.42]);
  S.giftSway = S.focus ? 0.08 : 0.3;
  S.snd.whoosh(); if (S.focus) S.snd.note(3);
  list.forEach(function (it) {
    var o = it[0], to = it[1], x0 = o.position.x, y0 = o.position.y, z0 = o.position.z, r0 = o.rotation.z, s0 = o.scale.x;
    tw(0.55, function (k) { o.position.set(x0 + (to.x - x0) * k, y0 + (to.y - y0) * k, z0 + (to.z - z0) * k); o.rotation.z = r0 + (to.rz - r0) * k; o.scale.setScalar(s0 + (it[2] - s0) * k); }, { ease: E.out });
  });
}
function furTex() {
  return canvasTex(256, 256, function (x, w, h) {
    x.fillStyle = '#a08a6c'; x.fillRect(0, 0, w, h);
    var i;
    for (i = 0; i < 900; i++) { x.strokeStyle = 'rgba(' + (Math.random() < 0.5 ? '70,52,36' : '200,184,156') + ',' + rnd(0.15, 0.4) + ')'; x.lineWidth = 1; var fx = Math.random() * w, fy = Math.random() * h; x.beginPath(); x.moveTo(fx, fy); x.lineTo(fx + rnd(-2, 2), fy + rnd(4, 9)); x.stroke(); }
    x.strokeStyle = 'rgba(48,34,24,.6)'; x.lineCap = 'round';
    for (i = 0; i < 24; i++) { var sx = 5 + i * 10.6 + rnd(-3, 3); x.lineWidth = rnd(1.5, 4); x.beginPath(); x.moveTo(sx, rnd(10, 40)); x.bezierCurveTo(sx + rnd(-10, 10), 90, sx + rnd(-10, 10), 150, sx + rnd(-6, 6), rnd(190, 240)); x.stroke(); }
  });
}
B.gato = function () {
  var g = new T.Group(), ft = furTex(), fur = new T.MeshStandardMaterial({ map: ft, metalness: 0, roughness: 0.95 });
  var cream = std(0xe9dcc6, { m: 0, r: 0.95 }), darkf = std(0x3a2c20, { m: 0, r: 0.95 }), pink = std(0xd9909a, { m: 0, r: 0.7 });
  var body = mesh(new T.SphereGeometry(0.42, 32, 24), fur, 0, -0.42, -0.02, g); body.scale.set(0.9, 1.08, 0.95);
  var chest = mesh(new T.SphereGeometry(0.27, 20, 16), cream, 0, -0.36, 0.2, g); chest.scale.set(0.78, 1.05, 0.6);
  for (var s = -1; s <= 1; s += 2) {
    mesh(new T.CapsuleGeometry(0.075, 0.3, 6, 12), fur, s * 0.13, -0.6, 0.27, g);
    var paw = mesh(new T.SphereGeometry(0.09, 14, 10), cream, s * 0.13, -0.82, 0.31, g); paw.scale.set(1, 0.7, 1.25);
    var hp = mesh(new T.SphereGeometry(0.13, 14, 10), fur, s * 0.31, -0.78, 0.1, g); hp.scale.set(0.9, 0.65, 1.5);
  }
  var tc = new T.CatmullRomCurve3([new T.Vector3(0, -0.72, -0.36), new T.Vector3(0.3, -0.8, -0.4), new T.Vector3(0.52, -0.78, -0.1), new T.Vector3(0.5, -0.76, 0.25), new T.Vector3(0.3, -0.78, 0.42)]);
  var tail = mesh(new T.TubeGeometry(tc, 24, 0.055, 10, false), fur, 0, 0, 0, g);
  mesh(new T.SphereGeometry(0.058, 10, 8), darkf, 0.3, -0.78, 0.42, g);
  var head = new T.Group(); head.position.set(0, 0.18, 0.1); g.add(head);
  var hd = mesh(new T.SphereGeometry(0.37, 32, 24), fur, 0, 0, 0, head); hd.scale.set(1.1, 0.95, 0.96); hd.rotation.y = -PI / 2;
  for (s = -1; s <= 1; s += 2) {
    var ear = new T.Group(); ear.position.set(s * 0.25, 0.3, -0.02); ear.rotation.z = s * -0.35; head.add(ear);
    var eo = mesh(new T.ConeGeometry(0.16, 0.36, 4), fur, 0, 0.1, 0, ear); eo.rotation.y = PI / 4; eo.scale.set(1, 1, 0.45);
    var ei = mesh(new T.ConeGeometry(0.1, 0.26, 4), pink, 0, 0.08, 0.035, ear); ei.rotation.y = PI / 4; ei.scale.set(1, 1, 0.3);
    var mz = mesh(new T.SphereGeometry(0.105, 16, 12), cream, s * 0.075, -0.1, 0.31, head); mz.scale.set(1.1, 0.85, 0.8);
    mesh(new T.SphereGeometry(0.092, 16, 12), std(0x1a140f, { m: 0, r: 0.6 }), s * 0.155, 0.045, 0.265, head);
    mesh(new T.SphereGeometry(0.082, 20, 16), phys(0x86a8ad, { m: 0, r: 0.08, e: 0x1a2a2c }), s * 0.155, 0.045, 0.283, head);
    var pu = mesh(new T.SphereGeometry(0.05, 14, 10), phys(0x050505, { m: 0, r: 0.05 }), s * 0.157, 0.045, 0.335, head); pu.scale.set(0.72, 1, 0.4);
    mesh(new T.SphereGeometry(0.014, 8, 6), basic(0xffffff), s * 0.157 + 0.02, 0.075, 0.362, head);
    for (var wv = 0; wv < 3; wv++) { var wh = mesh(new T.CylinderGeometry(0.003, 0.003, 0.36, 4), basic(0xfaf6ee), s * 0.27, -0.1 - wv * 0.03, 0.3, head); wh.rotation.set(0, s * -0.35, PI / 2 + s * (0.18 - wv * 0.18)); }
  }
  mesh(new T.SphereGeometry(0.07, 12, 10), cream, 0, -0.17, 0.3, head).scale.set(1, 0.7, 0.8);
  var nose = mesh(new T.ConeGeometry(0.035, 0.035, 3), std(0x8a4a48, { m: 0, r: 0.5 }), 0, -0.045, 0.395, head); nose.rotation.set(PI, 0, 0); nose.scale.z = 0.6;
  var gl = glow(0xffd9a0, 3, 3, 0.22); gl.position.set(0, -0.2, -0.6); g.add(gl);
  var hop = 0;
  g.position.y = 0.18; g.scale.setScalar(0.95);
  g.userData.tick = function (t, dt) { hop = Math.max(0, hop - dt * 2); head.rotation.z = Math.sin(t * 1.1) * 0.16 + hop * 0.2; head.rotation.x = Math.sin(t * 0.7) * 0.06 - hop * 0.25; tail.rotation.y = Math.sin(t * 2.4) * 0.07; };
  g.userData.tap = function () { hop = 1; S.snd.meow(); };
  g.userData.sway = 0.45;
  return g;
};
B.anillo = function () {
  var g = new T.Group(), in0 = new T.Group(); g.add(in0);
  var sil = std(0xf4f6fa, { m: 1, r: 0.06 }), R = 0.58;
  var em = phys(0x12c07c, { m: 0.2, r: 0.03, e: 0x06603c }), di = phys(0xffffff, { m: 0.9, r: 0, irid: true, e: 0x2a2a30 });
  em.flatShading = true; di.flatShading = true;
  mesh(new T.TorusGeometry(R, 0.045, 16, 80), sil, 0, 0, 0, in0);
  [0.36, 0.62, 0.9].forEach(function (a) { for (var s = -1; s <= 1; s += 2) mesh(new T.SphereGeometry(0.056, 10, 8), sil, s * Math.sin(a) * R, Math.cos(a) * R, 0, in0).scale.set(0.6, 1, 1); });
  var fl = new T.Group(); fl.position.set(0, R + 0.075, 0); in0.add(fl);
  mesh(new T.CylinderGeometry(0.2, 0.06, 0.07, 6), sil, 0, -0.035, 0, fl);
  mesh(new T.CylinderGeometry(0.085, 0.105, 0.05, 10), em, 0, 0.045, 0, fl);
  mesh(new T.ConeGeometry(0.085, 0.03, 10), em, 0, 0.085, 0, fl);
  mesh(new T.TorusGeometry(0.108, 0.014, 8, 24), sil, 0, 0.03, 0, fl).rotation.x = PI / 2;
  var pg = new T.IcosahedronGeometry(1, 1), pb = new T.SphereGeometry(1, 12, 8);
  for (var i = 0; i < 6; i++) {
    var a = i / 6 * TAU, pv = new T.Group(); pv.rotation.y = -a; fl.add(pv);
    var bez = mesh(pb, sil, 0.225, 0.0, 0, pv); bez.scale.set(0.125, 0.03, 0.082);
    var st = mesh(pg, di, 0.225, 0.022, 0, pv); st.scale.set(0.108, 0.04, 0.066);
    var tip = mesh(new T.ConeGeometry(0.04, 0.07, 6), di, 0.345, 0.02, 0, pv); tip.rotation.z = -PI / 2; tip.scale.set(1, 1, 0.9);
    mesh(new T.SphereGeometry(0.014, 6, 6), sil, 0.385, 0.02, 0, pv);
  }
  for (var s2 = -1; s2 <= 1; s2 += 2) {
    var sx = s2 * Math.sin(0.76) * (R + 0.03), sy = Math.cos(0.76) * (R + 0.03);
    mesh(new T.CylinderGeometry(0.07, 0.04, 0.06, 8), sil, sx, sy, 0, in0).rotation.z = s2 * -0.76;
    mesh(new T.IcosahedronGeometry(0.05, 1), em, sx + s2 * 0.03, sy + 0.028, 0, in0);
  }
  var gl = glow(0x3de0a0, 1.4, 1.4, 0.5); gl.position.set(0, R + 0.14, 0); in0.add(gl);
  var tx = textSprite('C & J', '#ffd0e6', 'italic 600 64px ' + SERIF, 0.42); tx.position.set(0, -0.08, 0); tx.material.opacity = 0.8; in0.add(tx);
  in0.rotation.x = 0.95; in0.position.y = -0.22;
  g.userData.tick = function (t) { gl.material.opacity = 0.35 + 0.25 * Math.sin(t * 4); };
  g.userData.sway = 0.75;
  return g;
};

/* ---------- cajas del árbol ---------- */
var PAL = {
  n: { L: [0x7a3a5c, 0x9a6a84], A: [0xff5aa5, 0xffffff, 0x7a1040], O: [0xa84a78, 0xffc2de], g: 0xff2d7a },
  cumple: { L: [0x1f7a5c, 0xc4d6d0], A: [0x1fbf7f, 0xffffff, 0x0a5a3a], O: [0x168a62, 0xe6fff6], g: 0x3de0a0 },
  velas: { L: [0x7a5218, 0xa8843a], A: [0xffb347, 0xfff1d0, 0x7a3a00], O: [0xb87a28, 0xffe6b0], g: 0xffb347 },
  star: { L: [0x6a5618, 0x6a5618], A: [0xffd766, 0xffffff, 0x7a5a00], O: [0xd9a93a, 0xffffff], g: 0xffc94d }
};
function wrapTex(k) {
  S.wrap = S.wrap || [];
  if (S.wrap[k]) return S.wrap[k];
  var t = canvasTex(128, 128, function (x, w, h) {
    var i, j;
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(0,0,0,.2)'; x.strokeStyle = 'rgba(0,0,0,.2)';
    if (k === 0) { for (i = 0; i < 4; i++) for (j = 0; j < 4; j++) { x.beginPath(); x.arc(16 + i * 32 + (j % 2) * 16, 16 + j * 32, 5, 0, TAU); x.fill(); } }
    else if (k === 1) { x.lineWidth = 9; for (i = -4; i < 8; i++) { x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32 + 128, 128); x.stroke(); } }
    else if (k === 2) { for (i = 0; i < 3; i++) for (j = 0; j < 3; j++) { var cx = 21 + i * 43 + (j % 2) * 10, cy = 18 + j * 43; x.beginPath(); x.arc(cx - 5, cy, 5.5, 0, TAU); x.arc(cx + 5, cy, 5.5, 0, TAU); x.fill(); x.beginPath(); x.moveTo(cx - 10.5, cy + 2); x.lineTo(cx, cy + 15); x.lineTo(cx + 10.5, cy + 2); x.fill(); } }
    else { x.lineWidth = 3; for (i = 0; i < 4; i++) { x.beginPath(); x.moveTo(0, 16 + i * 32); x.lineTo(128, 16 + i * 32); x.stroke(); x.beginPath(); x.moveTo(16 + i * 32, 0); x.lineTo(16 + i * 32, 128); x.stroke(); } }
    for (i = 0; i < 260; i++) { x.fillStyle = 'rgba(0,0,0,' + rnd(0.01, 0.05) + ')'; x.fillRect(Math.random() * w, Math.random() * h, rnd(2, 14), 1); }
  });
  S.wrap[k] = repTex(t, 2, 2);
  return t;
}
function makeBox(d, s, big) {
  var kind = d === 8 ? 'cumple' : d === 7 ? 'velas' : d === 24 ? 'star' : 'n';
  var g = new T.Group(), b = { d: d, g: g, s: s, kind: kind, lid: null };
  b.mBody = phys(0x7a3a5c, { map: wrapTex(d % 4), m: 0.05, r: 0.42, cc: 0.55 });
  b.mRib = phys(0x9a6a84, { m: 0.25, r: 0.3, cc: 0.4, sheen: 0xffffff });
  if (kind === 'star' && !big) {
    b.mBody = std(0x6a5618, { m: 0.85, r: 0.25 });
    mesh(starGeo(s, s * 0.45, s * 0.16), b.mBody, 0, 0, 0, g);
    return b;
  }
  var dark = std(0x1a0a12, { m: 0, r: 1 });
  mesh(new T.BoxGeometry(s, s * 0.78, s), b.mBody, 0, -s * 0.01, 0, g);
  mesh(new T.BoxGeometry(s * 0.94, s * 0.02, s * 0.94), dark, 0, s * 0.385, 0, g);
  mesh(new T.BoxGeometry(s * 1.012, s * 0.785, s * 0.15), b.mRib, 0, -s * 0.01, 0, g);
  mesh(new T.BoxGeometry(s * 0.15, s * 0.785, s * 1.012), b.mRib, 0, -s * 0.01, 0, g);
  b.tissue = mesh(new T.IcosahedronGeometry(s * 0.4, 1), std(0xfff6fa, { m: 0, r: 0.9, flat: true }), 0, s * 0.33, 0, g); b.tissue.scale.set(1, 0.42, 1); b.tissue.visible = false;
  var p = b.lid = new T.Group(); p.position.set(0, s * 0.4, -s * 0.55); g.add(p);
  var L = new T.Group(); L.position.set(0, s * 0.1, s * 0.55); p.add(L);
  mesh(new T.BoxGeometry(s * 1.1, s * 0.2, s * 1.1), b.mBody, 0, 0, 0, L);
  mesh(new T.BoxGeometry(s * 1.115, s * 0.205, s * 0.16), b.mRib, 0, 0, 0, L);
  mesh(new T.BoxGeometry(s * 0.16, s * 0.205, s * 1.115), b.mRib, 0, 0, 0, L);
  // moño de cinta: dos lazos anchos, nudo y dos colas
  var lg = new T.TorusGeometry(s * 0.16, s * 0.022, 8, 22);
  for (var sd = -1; sd <= 1; sd += 2) {
    var lp = mesh(lg, b.mRib, sd * s * 0.17, s * 0.2, 0, L); lp.rotation.set(0, sd * 0.25, sd * -0.95); lp.scale.set(1.15, 0.62, 3.2);
    var lp2 = mesh(lg, b.mRib, sd * s * 0.1, s * 0.24, 0, L); lp2.rotation.set(0, PI / 2 + sd * 0.5, sd * -0.6); lp2.scale.set(0.8, 0.5, 2.6);
    var tl = mesh(new T.BoxGeometry(s * 0.3, s * 0.012, s * 0.13), b.mRib, sd * s * 0.2, s * 0.112, s * 0.2, L); tl.rotation.set(0.05, sd * -0.9, sd * -0.08);
  }
  var kn = mesh(new T.SphereGeometry(s * 0.06, 12, 10), b.mRib, 0, s * 0.15, 0, L); kn.scale.set(1.2, 0.9, 1.5);
  return b;
}
function applyPal(b, st) {
  var p = PAL[b.kind][st], s = b.s;
  b.mBody.color.setHex(p[0]); b.mRib.color.setHex(p[1]);
  b.mBody.emissive.setHex(st === 'A' ? p[2] : 0x000000);
  b.state = st;
  if (!b.lid) return;
  if (st === 'O') { b.lid.position.set(s * 0.66, -s * 0.27, -s * 0.55); b.lid.rotation.set(0, 0, -1.15); }
  else { b.lid.position.set(0, s * 0.4, -s * 0.55); b.lid.rotation.set(0, 0, 0); }
  if (b.tissue) b.tissue.visible = st === 'O';
}
function setBoxState(b, st) {
  applyPal(b, st);
  b.glow.visible = st === 'A' || (b.kind === 'cumple' && st === 'L');
  if (b.heart) b.heart.visible = st === 'O';
  var col = st === 'A' ? '#ffffff' : st === 'O' ? 'rgb(255,140,195)' : 'rgb(214,180,200)';
  if (b.kind === 'cumple' && st !== 'A') col = 'rgb(110,240,180)';
  if (b.num.material.map) b.num.material.map.dispose();
  b.num.material.map = numTex(b.d, col, b.wk); b.num.material.needsUpdate = true;
  if (b.q) { b.q.visible = st !== 'O'; b.q.material.opacity = st === 'A' ? 1 : 0.5; }
  if (b.wire) { b.wire.material.color.setHex(st === 'A' ? 0xffffff : st === 'O' ? PAL[b.kind].g : 0x8a4a6c); b.wire.material.opacity = st === 'L' ? 0.5 : 0.95; }
}
/* versión calendario: cada fecha es un casillero con su caja misteriosa */
function buildGrid() {
  var tree = S.tree = new T.Group(); S.scene.add(tree);
  S.boxes = []; S.hits = [];
  var port = (window.innerWidth || 1) / (window.innerHeight || 1) < 0.9;
  var cols = port ? 4 : 6, rows = 24 / cols, P = 1.3;
  S.gridW = cols * P; S.gridH = rows * P;
  var qTex = S.qTex = canvasTex(128, 128, function (x) {
    x.font = 'bold 96px ' + MONO; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = '#fff'; x.shadowBlur = 16; x.fillStyle = '#fff'; x.fillText('?', 64, 70);
  });
  var wireGeo = new T.EdgesGeometry(new T.BoxGeometry(P * 0.92, P * 0.92, 0.8));
  for (var d = 1; d <= 24; d++) {
    var i = d - 1, c = i % cols, r = (i / cols) | 0, s = d === 8 ? 0.72 : 0.6;
    var cell = new T.Group(); cell.position.set((c - (cols - 1) / 2) * P, ((rows - 1) / 2 - r) * P - 0.35, 0); tree.add(cell);
    var b = makeBox(d, s, true);
    b.wk = WK[new Date(2026, 11, d).getDay()];
    b.wire = new T.LineSegments(wireGeo, new T.LineBasicMaterial({ color: 0x8a4a6c, transparent: true, opacity: 0.5 })); cell.add(b.wire);
    b.base = new T.Vector3(0, -0.2, 0); b.g.position.copy(b.base); cell.add(b.g);
    b.glow = glow(PAL[b.kind].g, s * 3.6, s * 3.6, 0.55); b.g.add(b.glow);
    b.q = mesh(new T.PlaneGeometry(s * 0.72, s * 0.72), basic(0xffffff, { map: qTex, transparent: true, depthWrite: false }), 0, 0, s * 0.52, b.g);
    b.num = new T.Sprite(new T.SpriteMaterial({ transparent: true, depthWrite: false })); b.num.scale.set(0.46, 0.46, 1);
    b.num.position.set(-P * 0.26, P * 0.25, 0.42); cell.add(b.num);
    b.heart = glow(PAL[b.kind].g, s * 0.9, s * 0.9, 0.9); b.heart.position.set(0, s * 0.3, 0); b.g.add(b.heart);
    b.hit = mesh(new T.BoxGeometry(P * 0.94, P * 0.94, 0.9), basic(0xffffff, { visible: false }), 0, 0, 0, cell);
    b.hit.userData.d = d; S.hits.push(b.hit);
    b.pop = 0; b.shake = 0;
    S.boxes.push(b);
  }
  mesh(new T.PlaneGeometry(S.gridW + 0.5, S.gridH + 0.5), std(0x1a0812, { m: 0.85, r: 0.3 }), 0, -0.35, -0.5, tree);
  var hd = textSprite('diciembre 2026', '#ffb8dc', 'italic 600 40px ' + SERIF, 3.4); hd.position.set(0, S.gridH / 2 + 0.2, 0.3); tree.add(hd);
  S.lights = glow(0xff2d7a, S.gridW * 1.6, S.gridH * 1.3, 0.25); S.lights.position.set(0, -0.35, -1.2); tree.add(S.lights);
}
function buildTree() {
  var tree = S.tree = new T.Group(); S.scene.add(tree);
  S.boxes = []; S.hits = [];
  for (var d = 1; d <= 24; d++) {
    var i = d - 1, pos, s = d === 8 ? 0.8 : d === 7 ? 0.66 : d === 24 ? 0.5 : 0.56, a = i * GOLD;
    if (d === 24) pos = new T.Vector3(0, 3.7, 0);
    else { var tt = i / 22, r = 0.42 + 1.85 * Math.pow(1 - tt, 0.9); pos = new T.Vector3(Math.cos(a) * r, -3.3 + tt * 6.1, Math.sin(a) * r); }
    var b = makeBox(d, s, false);
    b.base = pos; b.g.position.copy(pos); if (d !== 24) b.g.rotation.y = -a;
    b.glow = glow(PAL[b.kind].g, s * 4.2, s * 4.2, 0.55); b.g.add(b.glow);
    b.num = new T.Sprite(new T.SpriteMaterial({ transparent: true, depthWrite: false })); b.num.scale.set(0.5, 0.5, 1);
    b.num.position.set(0, d === 24 ? s * 1.5 : s * 1.0, 0); b.g.add(b.num);
    if (d !== 24) { b.heart = glow(PAL[b.kind].g, s * 0.9, s * 0.9, 0.9); b.heart.position.set(0, s * 0.3, 0); b.g.add(b.heart); }
    b.hit = mesh(new T.SphereGeometry(Math.max(0.46, s * 0.8), 8, 6), basic(0xffffff, { visible: false }), 0, 0, 0, b.g);
    b.hit.userData.d = d; S.hits.push(b.hit);
    b.pop = 0; b.shake = 0;
    tree.add(b.g); S.boxes.push(b);
  }
  // guirnalda que pasa por todas las cajas
  var pts = [];
  for (var u = 0; u <= 220; u++) {
    var t2 = u / 220, r2 = (0.42 + 1.85 * Math.pow(1 - t2, 0.9)) * 0.9, a2 = t2 * 22 * GOLD;
    pts.push(new T.Vector3(Math.cos(a2) * r2, -3.3 + t2 * 6.1, Math.sin(a2) * r2));
  }
  var curve = new T.CatmullRomCurve3(pts);
  tree.add(new T.Mesh(new T.TubeGeometry(curve, 440, 0.012, 5, false), basic(0xff7ab6, { transparent: true, opacity: 0.55 })));
  var lp = curve.getSpacedPoints(150), la = new Float32Array(lp.length * 3);
  for (var k = 0; k < lp.length; k++) { la[k * 3] = lp[k].x; la[k * 3 + 1] = lp[k].y; la[k * 3 + 2] = lp[k].z; }
  var lg = new T.BufferGeometry(); lg.setAttribute('position', new T.BufferAttribute(la, 3));
  S.lights = new T.Points(lg, new T.PointsMaterial({ size: 0.16, map: S.glowTex, color: 0xffd0e6, transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
  tree.add(S.lights);
  var fl = mesh(new T.CircleGeometry(4, 48), basic(0xff2d7a, { map: S.glowTex, transparent: true, opacity: 0.4, blending: T.AdditiveBlending, depthWrite: false }), 0, -3.85, 0, tree);
  fl.rotation.x = -PI / 2;
}
function refresh() {
  var td = today(), avail = 0, n = 0;
  for (var i = 0; i < S.boxes.length; i++) {
    var b = S.boxes[i], st = isOpen(b.d) ? 'O' : b.d <= td ? 'A' : 'L';
    if (st === 'O') n++; if (st === 'A') avail++;
    if (b.state !== st) setBoxState(b, st);
  }
  S.today = td;
  S.sub.textContent = n + ' de 24 abiertos' + (S.preview ? ' · modo prueba' : '');
  if (S.mode !== 'tree') return;
  var dias;
  if (n >= 24) setHint('24 de 24 · te quiero mucho ♥');
  else if (td === 0) { dias = daysToStart(); setHint('falta' + (dias === 1 ? ' 1 día' : 'n ' + dias + ' días') + ' · el primer regalo se abre el 1 de diciembre'); }
  else if (avail) setHint(S.layout === 'grid' ? 'toca la fecha que brilla' : 'gira el árbol · toca el regalo que brilla');
  else setHint('ya abriste todo por hoy · vuelve mañana ♥');
}

/* ---------- DOM ---------- */
function setHint(t, big) { S.hint.className = 'adv-hint' + (big ? ' ttl' : ''); S.hint.textContent = t || ''; S.hint.style.display = t ? 'block' : 'none'; }
function toast(t, ms, cls) {
  clearTimeout(S.toastT);
  S.toast.className = 'adv-toast' + (cls ? ' ' + cls : '');
  S.toast.textContent = t;
  void S.toast.offsetWidth;
  S.toast.classList.add('on');
  S.toastT = setTimeout(function () { S.toast.classList.remove('on'); }, ms || 2600);
}
function buildDom() {
  // estilos: ./adviento.css · fuentes Caveat y Cormorant: <link> en index.html
  var r = S.root = el('div'); r.id = 'adv'; r.lang = 'es';
  S.canvas = el('canvas', null, null, r);
  S.canvas.setAttribute('role', 'img'); S.canvas.setAttribute('aria-label', 'Calendario de regalos en 3D');
  var top = el('div', 'adv-top', null, r), ttl = el('button', 'adv-ttl', null, top);
  el('b', null, 'Para ' + (S.data.para || 'ti'), ttl); S.sub = el('span', null, '', ttl);
  ttl.addEventListener('click', function () {
    var n = performance.now(); S.ttlTaps = (S.ttlTaps || []).filter(function (x) { return n - x < 3000; }); S.ttlTaps.push(n);
    if (S.ttlTaps.length >= 7) { S.ttlTaps = []; S.preview = !S.preview; toast(S.preview ? 'modo prueba: todo desbloqueado en esta visita' : 'modo prueba apagado'); refresh(); }
  });
  var btns = el('div', 'adv-btns', null, top);
  var bm = el('button', null, '\u266b', btns); bm.setAttribute('aria-label', 'Nuestras canciones');
  bm.addEventListener('click', function () { S.music.classList.add('on'); });
  S.bSnd = el('button', null, '', btns);
  S.bSnd.addEventListener('click', function () { S.store.muted = !S.store.muted; save(); S.snd.setMuted(S.store.muted); sndLabel(); });
  var bx = el('button', null, '←', btns); bx.setAttribute('aria-label', 'Volver');
  bx.addEventListener('click', function () { if (S.mode === 'tree') hide(); else if (S.mode === 'box' || S.mode === 'gift') closeGift(); });
  S.hint = el('div', 'adv-hint', '', r);
  S.big = el('div', 'adv-big', null, r);
  S.toast = el('div', 'adv-toast', '', r); S.toast.setAttribute('role', 'status');
  S.card = el('div', 'adv-card', null, r);
  S.light = el('div', 'adv-light', null, r);
  S.lightImg = el('img', null, null, S.light); S.lightImg.alt = 'Foto ampliada';
  S.lightN = el('div', 'adv-lc', '', S.light);
  var lx = el('button', 'adv-lx', '\u2715', S.light); lx.setAttribute('aria-label', 'Cerrar foto');
  S.lightPrev = el('button', 'adv-lp', '\u2039', S.light); S.lightPrev.setAttribute('aria-label', 'Foto anterior');
  S.lightNext = el('button', 'adv-ln', '\u203a', S.light); S.lightNext.setAttribute('aria-label', 'Foto siguiente');
  lx.addEventListener('click', function () { S.light.classList.remove('on'); });
  S.lightPrev.addEventListener('click', function () { S.lightIdx--; paintLight(-1); });
  S.lightNext.addEventListener('click', function () { S.lightIdx++; paintLight(1); });
  S.light.addEventListener('click', function (e) { if (e.target === S.light) S.light.classList.remove('on'); });
  buildMusic(r);
  S.readBtn = el('button', 'adv-read', 'leer mi nota', r);
  S.readBtn.addEventListener('click', function () { if (S.mode === 'gift' && !S.card.classList.contains('on')) showCard(S.cur); });
  document.body.appendChild(r);
  sndLabel();
}
function sndLabel() { S.bSnd.textContent = S.store.muted ? '♪ off' : '♪ on'; S.bSnd.setAttribute('aria-label', S.store.muted ? 'Activar sonido' : 'Silenciar'); }

/* ---------- escena ---------- */
function buildScene() {
  S.ren = new T.WebGLRenderer({ canvas: S.canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  S.ren.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  S.ren.setClearColor(0x000000, 1);
  S.ren.toneMapping = T.ACESFilmicToneMapping; S.ren.toneMappingExposure = 1.15;
  S.scene = new T.Scene(); S.scene.fog = new T.Fog(0x000000, 20, 36);
  S.cam = new T.PerspectiveCamera(42, 1, 0.1, 140);
  S.ray = new T.Raycaster();
  S.scene.add(new T.AmbientLight(0xffd0e6, 0.55));
  var dl = new T.DirectionalLight(0xffffff, 2.3); dl.position.set(3, 6, 8); S.scene.add(dl);
  var pl = new T.PointLight(0xff3d8f, 50, 30); pl.position.set(0, 0.5, 0); S.scene.add(pl);
  S.glowTex = canvasTex(64, 64, function (x) {
    var g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.55)'); g.addColorStop(0.6, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  });
  S.rayTex = rayTex();
  var et = canvasTex(512, 256, function (x) {
    var g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#fff0f8'); g.addColorStop(0.42, '#ffb8dc'); g.addColorStop(0.5, '#4e2446'); g.addColorStop(0.6, '#7a2a5c'); g.addColorStop(1, '#f6a8d2');
    x.fillStyle = g; x.fillRect(0, 0, 512, 256);
    x.fillStyle = 'rgba(255,255,255,.95)'; x.fillRect(120, 20, 26, 150); x.fillRect(372, 40, 14, 120);
    x.fillStyle = 'rgba(60,255,190,.4)'; x.fillRect(250, 60, 10, 90);
  });
  et.mapping = T.EquirectangularReflectionMapping;
  var pm = new T.PMREMGenerator(S.ren); S.scene.environment = pm.fromEquirectangular(et).texture; et.dispose(); pm.dispose();
  S.stage = new T.Group(); S.scene.add(S.stage);
  // nieve rosa + estrellas
  var n = 420, sp = S.snowPos = new Float32Array(n * 3);
  for (var i = 0; i < n; i++) { sp[i * 3] = rnd(-7, 7); sp[i * 3 + 1] = rnd(-7, 8); sp[i * 3 + 2] = rnd(-7, 6); }
  var sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(sp, 3));
  S.snow = new T.Points(sg, new T.PointsMaterial({ size: 0.1, map: S.glowTex, color: 0xffc4e0, transparent: true, opacity: 0.8, blending: T.AdditiveBlending, depthWrite: false }));
  S.snow.frustumCulled = false; S.scene.add(S.snow);
  var m = 500, st = new Float32Array(m * 3);
  for (var k = 0; k < m; k++) { var a = Math.random() * TAU, e = rnd(-0.6, 1.2), R = rnd(30, 50); st[k * 3] = Math.cos(a) * Math.cos(e) * R; st[k * 3 + 1] = Math.sin(e) * R; st[k * 3 + 2] = Math.sin(a) * Math.cos(e) * R - 20; }
  var stg = new T.BufferGeometry(); stg.setAttribute('position', new T.BufferAttribute(st, 3));
  var stars = new T.Points(stg, new T.PointsMaterial({ size: 0.35, map: S.glowTex, color: 0xffe6f2, transparent: true, opacity: 0.7, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
  stars.frustumCulled = false; S.scene.add(stars);
}
function resize() {
  var w = window.innerWidth || 1, h = window.innerHeight || 1, asp = w / h, tn = Math.tan(21 * PI / 180);
  S.ren.setSize(w, h, false);
  S.cam.aspect = asp;
  var nh = S.layout === 'grid' ? S.gridH + 3.2 : 9.6, nw = S.layout === 'grid' ? S.gridW + 0.5 : 5.3;
  S.D = Math.max(nh / (2 * tn), nw / (2 * tn * asp));
  S.cam.position.set(0, 0.25, S.D); S.cam.lookAt(0, 0.25, 0);
  S.cam.updateProjectionMatrix();
  S.scene.fog.near = S.D + 7; S.scene.fog.far = S.D + 24;
  S.stage.position.set(0, S.stageY, S.D - 6.5);
}

/* ---------- animación ---------- */
function tw(dur, fn, o) { o = o || {}; S.tws.push({ t: -(o.delay || 0), dur: dur, fn: fn, ease: o.ease || E.io, done: o.done }); }
function after(sec, fn) { tw(sec, function () {}, { done: fn }); }
function tick(dt) {
  var t = S.t, i, b;
  var list = S.tws; S.tws = [];
  for (i = 0; i < list.length; i++) {
    var x = list[i]; x.t += dt;
    if (x.t < 0) { S.tws.push(x); continue; }
    var k = Math.min(1, x.t / x.dur); x.fn(x.ease(k), k);
    if (k >= 1) { if (x.done) x.done(); } else S.tws.push(x);
  }
  // árbol
  var grid = S.layout === 'grid';
  if (grid) {
    var drag = S.ptr && S.ptr.moved && S.mode === 'tree', q4 = Math.min(1, dt * 4);
    S.tree.rotation.y += ((drag ? S.tiltX : Math.sin(t * 0.4) * 0.1) - S.tree.rotation.y) * q4;
    S.tree.rotation.x += ((drag ? S.tiltY : Math.sin(t * 0.31) * 0.035) - S.tree.rotation.x) * q4;
  } else if (!(S.ptr && S.mode === 'tree')) { S.vel += (0.14 - S.vel) * Math.min(1, dt * 1.4); S.tree.rotation.y += S.vel * dt; }
  var v = S.v3;
  for (i = 0; i < S.boxes.length; i++) {
    b = S.boxes[i];
    var sc = b.pop, y = b.base.y;
    if (b.state === 'A') { y += Math.sin(t * 2.2 + b.d) * 0.07; sc *= 1 + 0.07 * Math.sin(t * 4.4 + b.d); b.glow.material.opacity = 0.4 + 0.25 * Math.sin(t * 4.4 + b.d); b.mBody.emissiveIntensity = 0.3 + 0.22 * Math.sin(t * 4.4 + b.d); }
    else if (b.kind === 'cumple' && b.state === 'L') { sc *= 1 + 0.03 * Math.sin(t * 2 + 1); b.glow.material.opacity = 0.2 + 0.08 * Math.sin(t * 2 + 1); }
    b.g.position.y = y; b.g.scale.setScalar(Math.max(0.001, sc));
    if (b.shake > 0) { b.shake = Math.max(0, b.shake - dt * 2.2); b.g.rotation.z = Math.sin(t * 40) * 0.25 * b.shake; } else if (b.d !== 24) b.g.rotation.z = 0;
    if (grid) { b.g.rotation.y = b.state === 'A' ? Math.sin(t * 1.6 + b.d) * 0.35 : 0; b.num.material.opacity = 1; }
    else {
      if (b.d === 24) b.g.rotation.y = t * 0.8 - S.tree.rotation.y;
      b.g.getWorldPosition(v);
      b.num.material.opacity = clamp((v.z - S.tree.position.z + 0.9) / 1.6, 0.1, 1);
    }
    if (b.heart && b.heart.visible) b.heart.material.opacity = 0.6 + 0.3 * Math.sin(t * 3 + b.d);
  }
  S.lights.material.opacity = grid ? 0.2 + 0.08 * Math.sin(t * 1.7) : 0.6 + 0.3 * Math.sin(t * 3.1);
  // nieve
  var sp = S.snowPos;
  for (i = 0; i < sp.length; i += 3) { sp[i + 1] -= dt * (0.25 + (i % 7) * 0.04); sp[i] += Math.sin(t * 0.7 + i) * dt * 0.12; if (sp[i + 1] < -7) sp[i + 1] = 8; }
  S.snow.geometry.attributes.position.needsUpdate = true;
  tickParts(dt);
  // escenario
  for (i = S.inkW.length - 1; i >= 0; i--) { var iw = S.inkW[i]; iw.t += dt * 2.4; if (iw.t >= 1) { iw.el.style.opacity = ''; S.inkW.splice(i, 1); } else iw.el.style.opacity = iw.t.toFixed(2); }
  if (S.rays) S.rays.rotation.z = t * 0.12;
  if (S.cshake > 0) { S.cshake = Math.max(0, S.cshake - dt * 2.4); S.cam.position.x = rnd(-1, 1) * 0.08 * S.cshake; S.cam.position.y = 0.25 + rnd(-1, 1) * 0.08 * S.cshake; }
  if (S.sb) { S.shake = Math.max(0, (S.shake || 0) - dt * 2.4); S.sb.g.rotation.z = Math.sin(t * 34) * 0.16 * S.shake + Math.sin(t * 2) * 0.03; S.sb.g.rotation.y = -0.5 + Math.sin(t * 0.8) * 0.25; }
  if (S.gift) {
    if (!(S.ptr && S.ptr.moved && S.mode === 'gift')) {
      if (S.giftSpin) { S.gvel += (0.6 - S.gvel) * Math.min(1, dt * 1.5); S.gift.rotation.y += S.gvel * dt; }
      else S.gift.rotation.y += (Math.sin(t * 0.9) * (S.special && S.special !== 'fotos' ? 0.3 : S.giftSway) - S.gift.rotation.y) * Math.min(1, dt * 2.5);
    }
    if (S.giftTick) S.giftTick(t, dt);
    if (S.bounce > 0 && S.phase !== 'party') { S.bounce = Math.max(0, S.bounce - dt * 2.5); S.gift.position.y = 0.15 + Math.sin((1 - S.bounce) * PI) * 0.25; }
  }
  var lean = S.blowing ? 0.5 : 0;
  for (i = 0; i < S.flames.length; i++) {
    var f = S.flames[i]; f.a.visible = f.b.visible = f.lit;
    if (!f.lit) continue;
    var q = 1 + 0.14 * Math.sin(t * 17 + f.ph) + 0.08 * Math.sin(t * 29 + f.ph * 2) + (S.blowing ? 0.25 * Math.sin(t * 60 + f.ph) : 0);
    f.a.scale.set(f.sc * q * (1 + lean), f.sc * 1.7 * q * (1 - lean * 0.5), 1); f.b.scale.set(f.sc * 0.45 * q, f.sc * 0.8 * q * (1 - lean * 0.5), 1);
  }
  if (S.special === 'torta' && S.phase === 'blow' && S.blowing) {
    S.blowT += dt;
    var out = Math.min(S.flames.length, Math.floor(S.flames.length * S.blowT / 1.9));
    for (i = 0; i < out; i++) {
      var fo = S.flames[S.order[i]];
      if (fo.lit) { fo.lit = false; fo.a.getWorldPosition(v); burst({ pos: v.clone(), n: 5, speed: 0.12, up: 0.5, life: 1.3, grav: 0, drag: 0.4, size: 0.12, colors: [0x6a5a66, 0x8a7a86] }); }
    }
    if (out >= S.flames.length) party();
  }
  if (t < S.fwUntil && t > S.fwNext) { S.fwNext = t + rnd(0.35, 0.95); firework(); }
}
function loop(now) {
  if (!S || !S.running) return;
  S.raf = requestAnimationFrame(loop);
  var dt = Math.min(0.05, Math.max(0, (now - S.last) / 1000)); S.last = now; S.t += dt;
  try { tick(dt); S.ren.render(S.scene, S.cam); } catch (e) { S.running = false; fail(e); }
  if (((S.t / 20) | 0) !== S.chk) { S.chk = (S.t / 20) | 0; if (S.mode === 'tree' && today() !== S.today) refresh(); }
}

/* ---------- entrada ---------- */
function pick(list, x, y) {
  var r = S.canvas.getBoundingClientRect();
  S.v2.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  S.ray.setFromCamera(S.v2, S.cam);
  var h = S.ray.intersectObjects(list, false);
  return h.length ? h[0].object : null;
}
function onDown(e) {
  S.snd.resume();
  S.ptr = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), moved: false };
  try { S.canvas.setPointerCapture(e.pointerId); } catch (err) {}
  if (S.mode === 'gift' && S.special === 'torta' && S.phase === 'blow') { S.blowing = true; S.snd.blow(true); }
}
function onMove(e) {
  var p = S.ptr; if (!p) return;
  var dx = e.clientX - p.x; p.x = e.clientX; p.y = e.clientY;
  if (Math.abs(p.x - p.x0) + Math.abs(p.y - p.y0) > 12) p.moved = true;
  if (!p.moved) return;
  if (S.mode === 'tree') {
    if (S.layout === 'grid') { S.tiltX = clamp((p.x / (window.innerWidth || 1) - 0.5) * 0.9, -0.45, 0.45); S.tiltY = clamp((p.y / (window.innerHeight || 1) - 0.5) * 0.4, -0.2, 0.2); }
    else { S.tree.rotation.y += dx * 0.008; S.vel = clamp(dx * 0.45, -6, 6); }
  }
  else if (S.mode === 'gift' && S.gift && S.special !== 'torta') { S.gift.rotation.y += dx * 0.012; S.gvel = clamp(dx * 0.6, -8, 8); }
}
function onUp(e) {
  var p = S.ptr; S.ptr = null;
  if (S.blowing) { S.blowing = false; S.snd.blow(false); }
  if (!p || p.moved) return;
  var held = performance.now() - p.t;
  if (S.special === 'torta' && S.phase === 'blow') { if (held < 350 && S.blowT < 0.4) toast('mantén presionado para soplar', 1800); return; }
  if (held > 700) return;
  tap(e.clientX, e.clientY);
}
function tap(x, y) {
  var h;
  if (S.mode === 'tree') {
    h = pick(S.hits, x, y); if (!h) return;
    var d = h.userData.d;
    if (d <= today()) openDay(d); else lockedTap(d);
  } else if (S.mode === 'box') boxTap();
  else if (S.mode === 'gift') {
    if (S.special === 'velas' && S.phase === 'light') {
      h = pick(S.candleHits, x, y);
      var i = h ? h.userData.i : -1;
      if (i < 0 || S.flames[i].lit) { for (i = 0; i < S.flames.length; i++) if (!S.flames[i].lit) break; }
      if (i < S.flames.length) lightCandle(i);
      return;
    }
    if (S.special === 'fotos') { h = pick(S.grabs || [], x, y); if (h || S.focus) focusPhoto(h ? h.userData.p : null); return; }
    S.bounce = 1; S.gvel = 5; S.snd.sparkle();
    S.gift.getWorldPosition(S.v3);
    burst({ pos: S.v3.clone(), n: 40, speed: 1.8, life: 1.1, grav: -1, size: 0.08, colors: [0xff7ab6, 0xffffff] });
    if (S.giftTap) S.giftTap();
  }
}
var MSG = ['Paciencia, mi amor.', 'Sin trampa, te estoy viendo.', 'Todavía no. Lo bueno se espera.', 'Ese sigue dormido.'];
function lockedTap(d) {
  var b = S.boxes[d - 1], td = today(), left = td === 0 ? null : d - td;
  b.shake = 1; S.snd.locked();
  var when = 'Se abre el ' + d + ' de diciembre.';
  if (d === 8) toast('Este es el más especial. ' + (left === 1 ? 'Falta 1 día.' : left ? 'Faltan ' + left + ' días.' : when), 3000);
  else toast(MSG[(Math.random() * MSG.length) | 0] + ' ' + when, 2800);
}

/* ---------- abrir un regalo ---------- */
function openDay(d) {
  S.mode = 'busy'; S.cur = d; S.taps = 0; S.special = null; S.phase = null; S.flames = []; S.candleHits = []; S.grabs = []; S.focus = null;
  setHint(''); S.snd.whoosh(); S.snd.tap();
  tw(0.9, function (k) { S.tree.position.z = -24 * k; S.tree.position.y = -2 * k; });
  S.stageY = S.midY; S.stage.position.y = S.stageY;
  var sb = S.sb = makeBox(d, d === 8 ? 1.1 : 0.95, true); applyPal(sb, 'A'); sb.mBody.emissiveIntensity = 0.3;
  S.rays = mesh(new T.PlaneGeometry(8, 8), basic(PAL[sb.kind].g, { map: S.rayTex, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false }), 0, -0.05, -1.8, S.stage);
  sb.g.scale.setScalar(0.001); sb.g.position.set(0, -0.2, 0); S.stage.add(sb.g);
  var gl = S.sbGlow = glow(PAL[sb.kind].g, 5.5, 5.5, 0); gl.position.set(0, -0.2, -1.2); S.stage.add(gl);
  S.shake = 0;
  tw(0.8, function (k) { sb.g.scale.setScalar(Math.max(0.001, k)); gl.material.opacity = 0.45 * clamp(k, 0, 1); }, {
    delay: 0.45, ease: E.back, done: function () {
      S.mode = 'box'; S.need = isOpen(d) ? 1 : 3;
      setHint(d === 8 ? 'toca tu regalo de cumpleaños' : 'toca la caja para abrirla');
    }
  });
}
function boxTap() {
  S.taps++; S.shake = 1; S.snd.rattle(); S.snd.note(S.taps);
  S.sb.g.getWorldPosition(S.v3);
  burst({ pos: S.v3.clone(), n: 18, speed: 1.6, life: 0.8, grav: -1.5, size: 0.07, colors: [PAL[S.sb.kind].g, 0xffffff] });
  if (S.taps >= S.need) burstOpen();
  else setHint(S.taps === 1 ? 'otra vez…' : '¡una más!');
}
function burstOpen() {
  var d = S.cur, day = dayData(d), sb = S.sb, glw = S.sbGlow;
  S.mode = 'busy'; setHint('');
  S.snd.pop(); S.snd.sparkle(); S.cshake = 1;
  var rays = S.rays; tw(0.5, function (k) { if (rays) rays.material.opacity = 0.5 * k; }, { done: function () { tw(2.5, function (k) { if (rays) rays.material.opacity = 0.5 - 0.34 * k; }); } });
  sb.g.getWorldPosition(S.v3);
  burst({ pos: S.v3.clone(), n: d === 8 ? 260 : 150, speed: d === 8 ? 4.2 : 3.2, life: 1.6, grav: -2.2, size: 0.1, colors: [PAL[sb.kind].g, 0xffffff, 0xff7ab6] });
  var lid = sb.lid, ly = lid.position.y;
  tw(0.9, function (k) { lid.position.y = ly + 4.5 * k; lid.rotation.x = -5 * k; lid.rotation.z = 2 * k; }, { ease: E.out });
  tw(0.8, function (k) { sb.g.position.y = -0.2 - 2.6 * k; sb.g.scale.setScalar(Math.max(0.001, 1 - k)); glw.material.opacity = 0.45 * (1 - k); }, {
    delay: 0.35, done: function () { S.stage.remove(sb.g); S.stage.remove(glw); dispose(sb.g); glw.material.dispose(); if (S.sb === sb) S.sb = null; }
  });
  var h = S.gift = new T.Group(), obj = (B[day.obj] || B.corazon)(day);
  h.add(obj); S.giftTick = obj.userData.tick || null; S.giftTap = obj.userData.tap || null; S.giftSpin = !!obj.userData.spin; S.giftSway = obj.userData.sway || 0.55;
  h.scale.setScalar(0.001); h.position.set(0, -0.2, 0); S.stage.add(h); S.gvel = 4; S.bounce = 0;
  tw(1.1, function (k, raw) { h.scale.setScalar(Math.max(0.001, k)); h.position.y = -0.2 + 0.35 * raw; }, { delay: 0.2, ease: E.back, done: function () { if (S.gift === h) afterReveal(d, day); } });
  if (!isOpen(d)) { S.store.opened.push(d); save(); }
}
function afterReveal(d, day) {
  S.mode = 'gift';
  if (day.obj === 'polaroid') { S.special = 'fotos'; S.phase = 'look'; setHint('toca una foto para acercarla'); S.readBtn.style.display = 'block'; }
  else if (day.obj === 'cajamusical') { S.special = 'caja'; S.phase = 'wait'; setHint('toca la cajita de música'); }
  else if (day.obj === 'velas') { S.special = 'velas'; S.phase = 'light'; S.lit = 0; setHint('toca cada velita para encenderla · 0/7'); }
  else if (day.obj === 'torta') {
    S.special = 'torta'; S.phase = 'blow'; S.blowT = 0;
    S.order = S.flames.map(function (_, i) { return i; }).sort(function () { return Math.random() - 0.5; });
    S.snd.duck(0.12); S.snd.melody(CUMPLE, 104, 12);
    setHint('pide un deseo… y mantén presionado para soplar las ' + S.flames.length + ' velas');
  } else {
    if (day.final) { S.fwUntil = S.t + 12; S.fwNext = S.t + 0.3; confetti(); S.snd.fanfare(); }
    setHint(day.titulo || '', true);
    after(day.final ? 3.4 : 2.5, function () { if (S.cur === d && S.mode === 'gift' && !S.card.classList.contains('on')) showCard(d); });
  }
}
function lightCandle(i) {
  var f = S.flames[i], day = dayData(S.cur), ws = day.deseos || [];
  f.lit = true; S.lit++; S.snd.ignite(S.lit - 1);
  f.a.getWorldPosition(S.v3);
  burst({ pos: S.v3.clone(), n: 16, speed: 0.9, life: 0.9, grav: 0.6, size: 0.07, colors: [0xffb347, 0xfff1d0] });
  if (ws[S.lit - 1]) toast(ws[S.lit - 1], 3600, 'wish');
  setHint('toca cada velita para encenderla · ' + S.lit + '/7');
  if (S.lit >= S.flames.length) {
    S.phase = 'done'; setHint('');
    var d = S.cur;
    after(1.8, function () { if (S.cur !== d || S.special !== 'velas') return; lanterns(); S.snd.rise(); S.snd.sparkle(); });
    after(4.6, function () { if (S.cur !== d || S.special !== 'velas') return; showCard(d); });
  }
}
function party() {
  var d = S.cur;
  S.phase = 'party'; S.blowing = false; S.snd.blow(false); S.snd.stopMelody(); setHint('');
  after(0.5, function () {
    if (S.cur !== d || S.phase !== 'party') return;
    S.fwUntil = S.t + 16; S.fwNext = S.t; confetti(); S.snd.fanfare(); S.snd.duck(S.ambVol);
    bigText('feliz cumpleaños', S.data.para || '', 'mi princesa' + (S.data.edad ? ' · ' + S.data.edad + ' años' : ''));
    var h = S.gift; tw(0.9, function (k) { if (S.gift === h) h.position.y = 0.15 - 1.75 * k; });
  });
  after(6.2, function () {
    S.big.classList.remove('on');
    if (S.cur !== d || S.phase !== 'party') return;
    var h = S.gift; tw(0.9, function (k) { if (S.gift === h) h.position.y = -1.6 + 1.75 * k; });
    confetti(); showCard(d);
  });
}
function bigText(small, name, sub) {
  S.big.textContent = '';
  el('small', null, small, S.big);
  var b = el('b', null, null, S.big);
  for (var i = 0; i < name.length; i++) { var ch = el('i', null, name[i], b); ch.style.animationDelay = (0.25 + i * 0.12) + 's'; }
  if (sub) el('em', null, sub, S.big);
  S.big.classList.add('on');
}

/* ---------- pergamino ---------- */
function inkWrite(box, full, onDone) {
  var tokens = full.split(/(\n| )/), i = 0, nib = el('span', 'adv-nib'), n = 0;
  box.textContent = ''; box.appendChild(nib);
  clearInterval(S.typeT);
  function put(tok, anim) {
    if (tok === '\n') box.insertBefore(document.createElement('br'), nib);
    else if (tok === ' ') box.insertBefore(document.createTextNode(' '), nib);
    else if (tok) { var w = el('span', null, tok); if (anim) { w.style.opacity = '0.05'; S.inkW.push({ el: w, t: 0.05 }); } box.insertBefore(w, nib); return true; }
    return false;
  }
  function finish() {
    if (!S.typeT) return;
    clearInterval(S.typeT); S.typeT = null;
    while (i < tokens.length) put(tokens[i++], false);
    for (var q = 0; q < S.inkW.length; q++) S.inkW[q].el.style.opacity = '';
    S.inkW = [];
    if (nib.parentNode) nib.parentNode.removeChild(nib);
    onDone();
  }
  S.typeT = setInterval(function () {
    var wrote = false;
    while (i < tokens.length && !wrote) wrote = put(tokens[i++], true);
    if (wrote && (n++ % 2 === 0)) S.snd.scratch();
    if (S.follow) S.paper.scrollTop = S.paper.scrollHeight;
    if (i >= tokens.length) finish();
  }, 95);
  S.finishInk = finish;
}
function showCard(d) {
  var day = dayData(d), c = S.card, h = S.gift;
  c.textContent = ''; S.follow = true; setHint(''); S.readBtn.style.display = 'none'; if (S.focus) focusPhoto(null);
  el('div', 'adv-rod', null, c);
  var p = S.paper = el('div', 'adv-paper', null, c);
  el('div', 'adv-rod', null, c);
  p.addEventListener('pointerdown', function () { S.follow = false; });
  p.addEventListener('wheel', function () { S.follow = false; });
  el('div', 'adv-day', d + ' de diciembre', p);
  el('h2', null, day.titulo || '', p);
  var txt = el('div', 'adv-text', '', p), rest = el('div', 'adv-rest', null, p);
  txt.addEventListener('click', function () { if (S.finishInk) S.finishInk(); });
  if (day.deseos) { var ul = el('ul', 'adv-wishes', null, rest); day.deseos.forEach(function (w) { el('li', null, w, ul); }); }
  if (day.razon) { var rz = el('p', 'adv-rz', null, rest); el('b', null, 'Razón ' + d + ' de 24', rz); el('span', null, ' ' + day.razon, rz); }
  if (day.cancion && day.cancion.audio) songButton(day.cancion, rest);
  else if (day.cancion) {
    var sg = el('a', 'adv-song', null, rest); sg.href = day.cancion.url; sg.target = '_blank'; sg.rel = 'noopener';
    el('b', null, '▶ ' + day.cancion.t, sg); el('span', null, day.cancion.a + ' · se abre en YouTube', sg);
    sg.addEventListener('click', function () { S.snd.stopMelody(); pauseAmb(true); });
  }
  if (day.cupon) {
    var cu = el('div', 'adv-cup', null, rest);
    el('small', null, 'VALE POR', cu); el('b', null, day.cupon, cu);
    var note = el('em', null, '', cu), bt = el('button', null, '', cu);
    var paint = function () {
      var r = S.store.redeemed.indexOf(d) >= 0;
      cu.classList.toggle('done', r);
      note.textContent = r ? 'Canjeado. Muéstrale esta pantalla a ' + (S.data.de || 'tu novio') + '.' : 'No vence nunca. Se paga con un beso.';
      bt.textContent = r ? 'deshacer' : 'canjear';
    };
    bt.addEventListener('click', function () {
      var k = S.store.redeemed.indexOf(d);
      if (k >= 0) S.store.redeemed.splice(k, 1); else { S.store.redeemed.push(d); S.snd.stamp(); S.snd.fanfare(); confetti(); }
      save(); paint();
    });
    paint();
  }
  if (day.audio) {
    var ab = el('button', 'adv-wide', '▶ escucha mi voz', rest), au = null;
    ab.addEventListener('click', function () {
      if (!au) { au = S.audioEl = new Audio((S.base || '') + day.audio); au.addEventListener('ended', function () { ab.textContent = '▶ escucha otra vez'; S.snd.duck(S.ambVol); }); }
      if (au.paused) { S.snd.duck(0.05); au.play(); ab.textContent = '❚❚ pausar'; } else { au.pause(); S.snd.duck(S.ambVol); ab.textContent = '▶ seguir'; }
    });
  }
  var list = day.fotos || [];
  if (list.length) {
    var ph = el('div', 'adv-photos' + (list.length > 8 ? ' many' : list.length === 1 ? ' one' : ''), null, rest);
    list.forEach(function (src, k) {
      var b = el('button', null, null, ph), im = el('img', null, null, b);
      b.setAttribute('aria-label', 'Ver foto ' + (k + 1) + ' en grande');
      b.style.setProperty('--r', ((k * 37) % 7 - 3) * 0.9 + 'deg');
      im.alt = 'Foto ' + (k + 1) + ' del ' + d + ' de diciembre'; im.loading = 'lazy'; im.decoding = 'async'; im.src = (S.base || '') + src;
      b.addEventListener('click', function () { openLight(list, k, b); });
    });
  }
  var cl = el('button', 'adv-wide', S.layout === 'grid' ? 'volver al calendario' : 'volver al árbol', rest);
  cl.addEventListener('click', closeGift);
  // el regalo sube y el pergamino se desenrolla debajo
  S.snd.unroll();
  var y0 = S.stageY, sc0 = h ? h.scale.x : 1;
  tw(0.9, function (k) { S.stageY = y0 + (S.topY - y0) * k; S.stage.position.y = S.stageY; if (h && S.gift === h) h.scale.setScalar(sc0 + (0.52 - sc0) * k); if (S.rays) S.rays.scale.setScalar(1 - 0.45 * k); });
  void c.offsetWidth; c.classList.add('on');
  setTimeout(function () {
    if (S.cur !== d || !c.classList.contains('on')) return;
    inkWrite(txt, day.texto || '', function () {
      rest.classList.add('on'); S.snd.note(4);
      var bs = rest.querySelectorAll ? rest.querySelectorAll('.adv-photos button') : [];
      for (var k = 0; k < bs.length; k++) (function (b, k2) { setTimeout(function () { b.classList.add('on'); }, 150 + Math.min(k2, 12) * 110); })(bs[k], k);
    });
  }, 950);
}
function openLight(list, k, from) {
  var r0 = from && from.getBoundingClientRect ? from.getBoundingClientRect() : null, im = S.lightImg;
  S.lightList = list; S.lightIdx = k; S.light.classList.add('on'); im.style.visibility = 'hidden'; paintLight(0);
  S.snd.whoosh(); S.snd.note(2);
  var go = function () {
    im.style.visibility = 'visible';
    if (!r0 || !im.animate) return;
    var r1 = im.getBoundingClientRect(); if (!r1.width) return;
    var sx = r0.width / r1.width, dx = (r0.left + r0.width / 2) - (r1.left + r1.width / 2), dy = (r0.top + r0.height / 2) - (r1.top + r1.height / 2);
    im.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ') rotate(-9deg)' }, { transform: 'translate(0,0) scale(1.05) rotate(1.5deg)', offset: 0.72 }, { transform: 'none' }], { duration: 680, easing: 'cubic-bezier(.2,.8,.2,1)' });
  };
  if (im.complete && im.naturalWidth) requestAnimationFrame(go); else { im.onload = function () { im.onload = null; go(); }; im.onerror = function () { im.style.visibility = 'visible'; }; }
}
function paintLight(dir) {
  var n = S.lightList.length, im = S.lightImg; S.lightIdx = (S.lightIdx + n) % n;
  im.src = (S.base || '') + S.lightList[S.lightIdx];
  S.lightN.textContent = (S.lightIdx + 1) + ' / ' + n;
  S.lightPrev.style.display = S.lightNext.style.display = n > 1 ? 'block' : 'none';
  if (dir && im.animate) { S.snd.tap(); im.animate([{ transform: 'translateX(' + dir * 70 + 'px) scale(.9) rotate(' + dir * 4 + 'deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 340, easing: 'ease-out' }); }
}
/* ---------- canción real (mp3 en public/audio) ---------- */
function getSong(c) {
  S.songs = S.songs || {};
  var s = S.songs[c.audio];
  if (s) return s;
  var a = new Audio();
  a.preload = 'auto'; a.setAttribute('playsinline', ''); a.src = (S.base || '') + c.audio;
  s = { el: a, gain: null, mode: null, timer: 0 };
  // por Web Audio: fundidos que sí funcionan en iPhone (allí audio.volume no se puede cambiar)
  try { s.gain = S.snd.track(a) || null; } catch (e) { s.gain = null; }
  // listeners una sola vez; la nota abierta se registra en s.ui
  var ui = function (k) { if (s.ui) s.ui[k](); };
  a.addEventListener('timeupdate', function () { ui('prog'); });
  a.addEventListener('play', function () { ui('paint'); });
  a.addEventListener('pause', function () { ui('paint'); });
  a.addEventListener('ended', function () { s.mode = null; if (S) S.snd.duck(S.ambVol); ui('paint'); ui('prog'); });
  S.songs[c.audio] = s;
  return s;
}
function songVol(s, v, sec) {
  if (!s.gain) { s.el.volume = v; return; }
  var g = s.gain.gain, t = S.snd.time();
  g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
  if (sec) g.linearRampToValueAtTime(v, t + sec); else g.setValueAtTime(v, t);
}
function songPlay(s) { var p = s.el.play(); if (p && p.catch) p.catch(function () {}); }
/** Adelanto del coro (al tocar la caja musical). Devuelve su duración en segundos. */
function playPeek(c) {
  var s = getSong(c), ad = c.adelanto || {}, start = ad.inicio || 0, dur = ad.duracion || 14, a = s.el;
  clearTimeout(s.timer); s.mode = 'peek';
  S.snd.resume(); S.snd.stopMelody(); S.snd.duck(0.04);
  songVol(s, 0);
  var go = function () {
    try { a.currentTime = start; } catch (e) { /* aún sin metadatos */ }
    songVol(s, 1, 0.9);
  };
  songPlay(s); // dentro del toque: iPhone exige gesto para reproducir
  if (a.readyState >= 1) go(); else a.addEventListener('loadedmetadata', go, { once: true });
  s.timer = setTimeout(function () { stopSong(s, 1.6); }, dur * 1000);
  return dur;
}
function stopSong(s, fade) {
  clearTimeout(s.timer);
  var wasPeek = s.mode === 'peek';
  s.mode = null;
  songVol(s, 0, fade || 0.25);
  s.timer = setTimeout(function () {
    s.el.pause();
    if (!S) return;
    if (wasPeek) S.peekOn = false;
    if (s.ui) { s.ui.paint(); s.ui.prog(); }
    if (S.ambVol) S.snd.duck(S.ambVol);
  }, ((fade || 0.25) + 0.05) * 1000);
}
function stopAllSongs() {
  S.peekOn = false;
  for (var k in (S.songs || {})) { var s = S.songs[k]; if (s.mode || !s.el.paused) stopSong(s, 0.3); }
}
/** Botón de la nota: reproduce la canción completa aquí mismo. */
function songButton(c, parent) {
  var s = getSong(c), b = el('button', 'adv-song adv-play', null, parent);
  var ti = el('b', null, '', b), sub = el('span', null, '', b), bar = el('i', 'adv-prog', null, b);
  var paint = function () {
    var on = s.mode === 'full' && !s.el.paused;
    ti.textContent = (on ? '❚❚ ' : '▶ ') + c.t;
    sub.textContent = c.a + (on ? ' · sonando' : s.el.currentTime > 1 && s.mode === 'full' ? ' · en pausa' : ' · toca para escucharla');
    b.setAttribute('aria-label', (on ? 'Pausar ' : 'Reproducir ') + c.t);
  };
  var prog = function () { var d = s.el.duration; bar.style.transform = 'scaleX(' + (s.mode === 'full' && d ? s.el.currentTime / d : 0) + ')'; };
  s.ui = { paint: paint, prog: prog };
  b.addEventListener('click', function () {
    S.snd.resume();
    if (s.mode === 'full' && !s.el.paused) { s.el.pause(); S.snd.duck(S.ambVol); paint(); return; }
    clearTimeout(s.timer); S.peekOn = false;
    if (s.mode !== 'full') { try { s.el.currentTime = 0; } catch (e) { /* sin metadatos */ } }
    s.mode = 'full'; S.snd.stopMelody(); S.snd.duck(0.04); songVol(s, 1, 0.3); songPlay(s); paint();
  });
  paint(); prog();
}
function pauseAmb(p) {
  S.ambVol = p ? 0 : 0.5; S.snd.duck(S.ambVol);
  if (S.ambBtn) S.ambBtn.textContent = p ? 'reanudar la música del árbol' : 'pausar la música del árbol';
}
function buildMusic(r) {
  var m = S.music = el('div', 'adv-music', null, r), box = el('div', 'adv-mbox', null, m), songs = S.data.canciones || [];
  el('h2', null, 'Nuestras canciones', box);
  el('p', null, 'Se abren en YouTube. La música del árbol se pausa sola.', box);
  var rndA = el('a', 'adv-song', null, box); rndA.target = '_blank'; rndA.rel = 'noopener';
  el('b', null, '▶ una al azar', rndA); el('span', null, 'que escoja la suerte', rndA);
  function pickRnd() { if (songs.length) rndA.href = songs[(Math.random() * songs.length) | 0].url; }
  pickRnd(); rndA.addEventListener('click', function () { pauseAmb(true); setTimeout(pickRnd, 400); });
  songs.forEach(function (s) {
    var a = el('a', 'adv-song', null, box); a.href = s.url; a.target = '_blank'; a.rel = 'noopener';
    el('b', null, s.t, a); el('span', null, s.a, a);
    a.addEventListener('click', function () { pauseAmb(true); });
  });
  S.ambBtn = el('button', 'adv-wide', 'pausar la música del árbol', box);
  S.ambBtn.addEventListener('click', function () { pauseAmb(S.ambVol > 0); });
  var x = el('button', 'adv-wide', 'cerrar', box); x.addEventListener('click', function () { m.classList.remove('on'); });
  m.addEventListener('click', function (e) { if (e.target === m) m.classList.remove('on'); });
}
function closeGift() {
  if (S.mode !== 'gift' && S.mode !== 'box') return;
  var d = S.cur, h = S.gift, sb = S.sb, glw = S.sbGlow, rays = S.rays;
  S.rays = null; S.finishInk = null; S.inkW = []; S.music.classList.remove('on'); S.readBtn.style.display = 'none'; S.grabs = []; S.focus = null;
  S.mode = 'busy'; S.special = null; S.phase = null; S.blowing = false; S.fwUntil = 0;
  S.snd.blow(false); S.snd.stopMelody(); S.snd.duck(S.ambVol); S.snd.whoosh();
  if (S.audioEl) { try { S.audioEl.pause(); } catch (e) {} S.audioEl = null; }
  stopAllSongs();
  clearInterval(S.typeT); S.typeT = null; clearTimeout(S.toastT); S.toast.classList.remove('on');
  S.card.classList.remove('on'); S.big.classList.remove('on'); S.light.classList.remove('on'); setHint('');
  S.gift = null; S.giftTick = null; S.giftTap = null; S.sb = null;
  var hs = h ? h.scale.x : 1;
  tw(0.5, function (k) { if (rays) rays.material.opacity *= (1 - k); if (h) h.scale.setScalar(Math.max(0.001, hs * (1 - k))); if (sb) sb.g.scale.setScalar(Math.max(0.001, 1 - k)); }, {
    done: function () {
      if (h) { S.stage.remove(h); dispose(h); }
      if (rays) { S.stage.remove(rays); rays.geometry.dispose(); rays.material.dispose(); }
      if (sb) { S.stage.remove(sb.g); dispose(sb.g); S.stage.remove(glw); }
      S.flames = []; S.candleHits = [];
    }
  });
  tw(0.9, function (k) { S.tree.position.z = -24 * (1 - k); S.tree.position.y = -2 * (1 - k); }, {
    delay: 0.25, done: function () {
      S.mode = 'tree'; refresh();
      if (S.store.opened.length >= 24 && d === 24) toast('Abriste los 24. Feliz Navidad, mi amor ♥', 4200);
    }
  });
}

/* ---------- entrar / salir ---------- */
function intro() {
  S.mode = 'busy'; setHint('');
  S.tree.position.set(0, 0, 0); S.tree.rotation.set(0, 0, 0);
  for (var i = 0; i < S.boxes.length; i++) S.boxes[i].pop = 0;
  S.boxes.forEach(function (b, i) {
    tw(0.5, function (k) { b.pop = k; }, { delay: 1.1 + i * 0.075, ease: E.back });
    after(1.1 + i * 0.075, function () { if (S.running) S.snd.note(i % 15); });
  });
  after(1.1 + 24 * 0.075 + 0.4, function () { S.mode = 'tree'; refresh(); });
  refresh();
}
function show() {
  var g = S.o.garden, o = S.o;
  S.root.style.display = 'block';
  resize();
  if (g) { g.style.transition = 'transform 1.3s cubic-bezier(.7,0,.9,.5), opacity 1.1s ease .2s'; g.style.transformOrigin = '50% 50%'; g.style.transform = 'scale(6)'; g.style.opacity = '0'; }
  requestAnimationFrame(function () { requestAnimationFrame(function () { S.root.classList.add('on'); }); });
  S.snd.resume(); S.snd.whoosh(); S.snd.rise(); S.snd.startAmb(); S.snd.duck(S.ambVol);
  S.running = true; S.last = performance.now(); S.raf = requestAnimationFrame(loop);
  setTimeout(function () { if (S && S.running && S.o === o && o.onHidden) o.onHidden(); }, 1500);
  intro();
}
function hide() {
  if (S.mode !== 'tree') return;
  S.mode = 'busy';
  var g = S.o.garden;
  S.root.classList.remove('on');
  if (S.o.onClose) S.o.onClose();
  if (g) { g.style.transition = 'transform 1.2s cubic-bezier(.2,.8,.2,1), opacity .9s ease'; g.style.transform = 'none'; g.style.opacity = '1'; }
  S.snd.whoosh(); S.snd.stopAmb(); stopAllSongs();
  setTimeout(function () { if (!S) return; S.running = false; cancelAnimationFrame(S.raf); S.root.style.display = 'none'; S.tws = []; clearParts(); }, 1200);
}
function fail(e) {
  try { console.error(String(e && e.message || e)); } catch (x) {}
  if (!S || !S.root) return;
  var d = S.root.querySelector('.adv-err');
  if (!d) {
    d = el('button', 'adv-err', null, S.root);
    d.addEventListener('click', function () {
      var o = S && S.o, g = o && o.garden;
      if (g) { g.style.transform = 'none'; g.style.opacity = '1'; }
      destroy();
      if (o && o.onClose) o.onClose();
    });
  }
  d.textContent = 'Este dispositivo no pudo abrir el árbol en 3D. Toca para volver al jardín ♥';
  S.root.style.display = 'block'; S.root.classList.add('on');
}
function bind() {
  var c = S.canvas;
  c.addEventListener('pointerdown', onDown); c.addEventListener('pointermove', onMove);
  c.addEventListener('pointerup', onUp); c.addEventListener('pointercancel', function () { S.ptr = null; if (S.blowing) { S.blowing = false; S.snd.blow(false); } });
  c.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  // iPhone: el audio se suspende al salir a YouTube o bloquear; se reanuda al siguiente toque
  S.root.addEventListener('click', function () { S.snd.resume(); var k = S.o.keep; if (k && k.paused) { try { k.play().catch(function () {}); } catch (e) {} } });
  S.onVis = function () { var k = S && S.o.keep; if (k && document.hidden) { try { k.pause(); } catch (e) {} } };
  document.addEventListener('visibilitychange', S.onVis);
  S.onResize = function () { if (S && S.running) resize(); };
  window.addEventListener('resize', S.onResize);
}

/** Modo prueba: `"prueba": true` en regalos.json o `?prueba` en la URL (o 7 toques al título). */
function previewFlag(data) {
  if (data && data.prueba) return true;
  try { return new URLSearchParams(window.location.search).has('prueba'); } catch (e) { return false; }
}

/**
 * Abre el calendario.
 * @param {object} o
 * @param {AudioContext|null} o.audio   contexto de audio desbloqueado por el toque del usuario
 * @param {HTMLAudioElement} [o.keep]   audio mudo en bucle (iPhone: suena aunque esté en silencio)
 * @param {object} o.data               contenido de regalos.json
 * @param {string} [o.base]             prefijo para las rutas de fotos (import.meta.env.BASE_URL)
 * @param {HTMLElement} [o.garden]      elemento del jardín, para la transición de entrada/salida
 * @param {'tree'|'grid'} [o.layout]
 * @param {Function} [o.onHidden]       el jardín ya no se ve (puede pausar su render)
 * @param {Function} [o.onClose]        se cerró el calendario
 */
export function open(o) {
  if (S) { S.o = o; show(); return; }
  S = { o: o, layout: o.layout === 'grid' ? 'grid' : 'tree', tiltX: 0, tiltY: 0, data: o.data || { dias: [] }, base: o.base || '', tws: [], parts: [], flames: [], candleHits: [], boxes: [], hits: [], t: 0, mode: 'busy', inkW: [], ambVol: 0.5, stageY: 0.55, midY: 0.55, topY: 1.7, cshake: 0, follow: true, store: load(), preview: previewFlag(o.data), vel: 0.14, gvel: 0, fwUntil: 0, fwNext: 0, chk: 0 };
  try {
    S.v2 = new T.Vector2(); S.v3 = new T.Vector3();
    buildDom(); buildScene();
    S.snd = makeSound(o.audio, S.store.muted);
    if (S.layout === 'grid') buildGrid(); else buildTree();
    bind(); show();
  } catch (e) {
    if (!S.snd) S.snd = makeSound(null);
    fail(e);
  }
}

/** Libera todo: render loop, listeners, DOM y contexto WebGL. */
export function destroy() {
  if (!S) return;
  S.running = false; cancelAnimationFrame(S.raf);
  try { S.snd.stopAmb(); S.snd.blow(false); } catch (e) { /* sin audio */ }
  clearInterval(S.typeT); clearTimeout(S.toastT);
  for (var k in (S.songs || {})) { clearTimeout(S.songs[k].timer); S.songs[k].el.pause(); }
  if (S.onResize) window.removeEventListener('resize', S.onResize);
  if (S.onVis) document.removeEventListener('visibilitychange', S.onVis);
  if (S.root && S.root.parentNode) S.root.parentNode.removeChild(S.root);
  try { S.ren.dispose(); } catch (e) { /* ya liberado */ }
  S = null;
}

// solo en `npm run dev`: atajos para probar regalos desde la consola (no existe en el build)
if (import.meta.env.DEV) window.__adviento = { openDay: function (d) { if (S && S.mode === 'tree') openDay(d); } };
