// Detección de tono (algoritmo YIN). Devuelve Hz o null. Sin DOM.
function detectPitch(buf, sr, lo = 70, hi = 1400) {
  const max = Math.floor(sr / lo), min = Math.floor(sr / hi), W = buf.length - max;
  const d = new Float32Array(max + 1);
  let sum = 0, best = 0;
  d[0] = 1;
  for (let tau = 1; tau <= max; tau++) {
    let diff = 0;
    for (let i = 0; i < W; i++) { const x = buf[i] - buf[i + tau]; diff += x * x; }
    sum += diff;
    d[tau] = sum ? diff * tau / sum : 1;
    if (tau > min + 1 && d[tau - 1] < .15 && d[tau] >= d[tau - 1]) { best = tau - 1; break; }
  }
  if (!best) return null;
  const a = d[best - 1], b = d[best], c = d[best + 1], bend = a - 2 * b + c;
  return sr / (best + (bend ? (a - c) / (2 * bend) : 0));
}
const midiFloat = hz => 69 + 12 * Math.log2(hz / 440);
const rms = buf => Math.sqrt(buf.reduce((t, x) => t + x * x, 0) / buf.length);
if (typeof module !== 'undefined') module.exports = { detectPitch, midiFloat, rms };
