// Juez de la pista (sin DOM): compara lo que oye el micrófono con las notas
// notes: [{ midi, time }] en segundos. wait = la pista espera a que aciertes.
function createJudge(notes, wait) {
  const res = notes.map(() => null);
  let i = 0, onsetAt = -1, usedOnset = -1, lastMidi = null, streak = 0, last = null, errors = 0;
  // en las cuerdas graves el micrófono a veces oye la octava de arriba
  const same = (heard, want) => Math.round(heard) === want || (want <= 52 && Math.round(heard) === want + 12);
  return {
    res,
    get index() { return i; },
    get errors() { return errors; },
    feed(t, heard, onset) {
      if (onset) onsetAt = t;
      const stable = heard !== null && last !== null && Math.abs(heard - last) < .4; // dos lecturas iguales
      last = heard;
      const out = [];
      while (!wait && i < notes.length && t > notes[i].time + .35) { res[i] = { ok: false }; out.push(i); i++; lastMidi = null; }
      const n = notes[i];
      if (!n || !stable || (!wait && t < n.time - .25)) return out;
      const fresh = onsetAt > usedOnset;
      if (same(heard, n.midi) && (fresh || lastMidi !== n.midi)) {
        const off = (heard - Math.round(heard)) * 100, dt = wait || !fresh ? 0 : onsetAt - n.time;
        res[i] = { ok: true, dt, cents: off };
        usedOnset = onsetAt; lastMidi = n.midi; out.push(i); i++;
      } else if (wait && fresh && t - onsetAt > .12 && !same(heard, n.midi) && lastMidi !== Math.round(heard)) {
        errors++; usedOnset = onsetAt;
      }
      return out;
    },
  };
}
function summarize(res, errors = 0) {
  const hits = res.filter(r => r?.ok), total = res.length;
  const avg = f => (hits.length ? hits.reduce((t, r) => t + f(r), 0) / hits.length : 0);
  const points = res.reduce((t, r) => t + (!r?.ok ? 0 : Math.abs(r.dt) < .12 ? 100 : Math.abs(r.dt) < .25 ? 80 : 60), 0);
  return {
    hits: hits.length, total, errors,
    score: total ? Math.round(points / (total + errors)) : 0,
    dt: Math.round(avg(r => r.dt) * 1000), spread: Math.round(avg(r => Math.abs(r.dt)) * 1000),
    cents: Math.round(avg(r => Math.abs(r.cents))),
  };
}
if (typeof module !== 'undefined') module.exports = { createJudge, summarize };
