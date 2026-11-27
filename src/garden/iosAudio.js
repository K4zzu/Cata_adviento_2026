/*
 * Audio en iPhone:
 * - El AudioContext solo arranca dentro de un gesto del usuario (toque).
 * - Con el interruptor lateral en silencio, Web Audio no suena… salvo que haya
 *   un <audio> reproduciéndose. Un WAV mudo en bucle cambia la sesión de audio
 *   a "reproducción" y así el sonido del calendario se oye igual.
 */

/** Crea (o reanuda) el AudioContext. Llamar dentro de un handler de toque/click. */
export function unlockAudioContext(existing) {
  let ac = existing || null;
  try {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ac = AC ? new AC() : null;
    }
    if (ac && ac.state !== 'running') ac.resume();
  } catch {
    ac = null;
  }
  return ac;
}

/** <audio> con 0,1 s de silencio (WAV PCM 8 bits, 44,1 kHz) en bucle. */
export function createSilentLoop() {
  const n = 4410, b = new Uint8Array(44 + n), v = new DataView(b.buffer);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 44100, true); v.setUint32(28, 44100, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  w(36, 'data'); v.setUint32(40, n, true); b.fill(128, 44);
  const el = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' })));
  el.loop = true;
  el.setAttribute('playsinline', '');
  return el;
}

export function playQuietly(el) {
  try {
    const p = el.play();
    if (p && p.catch) p.catch(() => {});
  } catch { /* el navegador no dejó reproducir */ }
}
