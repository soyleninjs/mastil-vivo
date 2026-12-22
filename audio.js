// Cuerda pulsada sintetizada (Karplus-Strong): sin archivos de sonido
let ctx, out;
const cache = {}, ringing = {};
function audio() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    out = ctx.createDynamicsCompressor();
    // caja de resonancia: dos realces graves y menos brillo
    const eq = [['peaking', 110, 4], ['peaking', 220, 3], ['highshelf', 4500, -8]].map(([type, freq, db]) => {
      const f = ctx.createBiquadFilter();
      f.type = type; f.frequency.value = freq; f.gain.value = db;
      return f;
    });
    [out, ...eq, ctx.destination].reduce((a, b) => a.connect(b));
  }
  if (ctx.state !== 'running') ctx.resume();
  return ctx;
}
const hz = m => 440 * 2 ** ((m - 69) / 12);
function stringBuffer(midi, mute) {
  const key = midi + (mute ? 'm' : '');
  if (cache[key]) return cache[key];
  const sr = ctx.sampleRate, n = Math.floor(sr / hz(midi)), len = Math.floor(sr * (mute ? .5 : 3));
  const b = ctx.createBuffer(1, len, sr), d = b.getChannelData(0), k = mute ? .46 : .4985;
  const noise = Float32Array.from({ length: n }, () => Math.random() * 2 - 1), pos = Math.round(n * .18); // punto donde ataca la púa
  let peak = 0;
  for (let i = 0; i < n; i++) {
    d[i] = (noise[i] + noise[(i + n - 1) % n]) / 2 - (noise[(i + n - pos) % n] + noise[(i + 2 * n - 1 - pos) % n]) / 2;
    peak = Math.max(peak, Math.abs(d[i]));
  }
  for (let i = 0; i < n; i++) d[i] /= peak; // todas las notas atacan igual de fuerte
  for (let i = n; i < len; i++) d[i] = k * (d[i - n] + (i > n ? d[i - n - 1] : 0));
  return (cache[key] = { b, rate: hz(midi) * (n + .5) / sr }); // rate corrige la afinación del retardo entero
}
function pluck(n, t, dur = 1, from) {
  audio();
  t = Math.max(t ?? 0, ctx.currentTime);
  const midi = soundOf(n), { b, rate } = stringBuffer(midi, n.fx === 'm');
  const src = ctx.createBufferSource(), g = ctx.createGain(), r = src.playbackRate;
  src.buffer = b;
  g.gain.value = 'hpst'.includes(n.fx || '-') ? .45 : .8;
  r.setValueAtTime(rate, t);
  if (n.fx === 's' && from) {
    r.setValueAtTime(rate * 2 ** ((from - midi) / 12), t);
    r.exponentialRampToValueAtTime(rate, t + Math.min(.15, dur / 2));
  }
  if (n.fx === 'b') r.exponentialRampToValueAtTime(rate * 2 ** (2 / 12), t + Math.min(.6, dur / 2));
  if (n.fx === 'v') {
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    lfo.frequency.value = 5;
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(rate * .018, t + .4);
    lfo.connect(depth).connect(r);
    lfo.start(t); lfo.stop(t + 3);
  }
  ringing[n.s]?.gain.setTargetAtTime(0, t, .015); // una cuerda solo suena una nota a la vez
  ringing[n.s] = g;
  src.connect(g).connect(out);
  src.start(t);
}
function click(t, strong) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.value = strong ? 1600 : 1100;
  g.gain.setValueAtTime(.18, t);
  g.gain.exponentialRampToValueAtTime(.001, t + .05);
  o.connect(g).connect(out);
  o.start(t); o.stop(t + .06);
}
const strum = (notes, t) => { audio(); t ??= ctx.currentTime; notes.forEach((n, i) => pluck(n, t + i * .035)); };
function silence() { for (const s in ringing) { ringing[s].gain.cancelScheduledValues(0); ringing[s].gain.setTargetAtTime(0, ctx.currentTime, .03); delete ringing[s]; } }
