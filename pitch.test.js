const { test } = require('node:test');
const assert = require('node:assert');
const { detectPitch, midiFloat } = require('./pitch.js');
const { createJudge, summarize } = require('./game.js');

const tone = (hz, sr = 48000, n = 2048) => Float32Array.from({ length: n }, (_, i) =>
  [1, .8, .5, .3].reduce((t, a, k) => t + a * Math.sin(2 * Math.PI * hz * (k + 1) * i / sr + k), 0) / 3);

test('detecta todo el rango de la guitarra', () => {
  for (const sr of [44100, 48000]) for (let m = 40; m <= 83; m++) {
    const got = midiFloat(detectPitch(tone(440 * 2 ** ((m - 69) / 12), sr), sr));
    assert(Math.abs(got - m) < .1, `midi ${m} @${sr}: ${got}`);
  }
  assert.equal(detectPitch(new Float32Array(2048), 48000), null);
});

const play = (judge, t, midi) => { judge.feed(t, midi, true); return judge.feed(t + .025, midi, false); };

test('juez a tiempo: acierto, repetida sin atacar y fallo', () => {
  const j = createJudge([{ midi: 64, time: 1 }, { midi: 64, time: 2 }, { midi: 67, time: 3 }], false);
  play(j, 1.05, 64);
  j.feed(2, 64, false); j.feed(2.1, 64, false); // la primera sigue sonando: no cuenta
  assert.equal(j.index, 1);
  j.feed(2.5, null, false);
  assert.equal(j.res[1].ok, false);
  play(j, 2.8, 67);
  assert.equal(j.res[2].ok, true);
  assert(Math.abs(j.res[2].dt + .2) < 1e-9);
  assert.deepEqual([summarize(j.res).hits, summarize(j.res).score], [2, 60]);
});

test('juez a tu ritmo: espera y cuenta errores', () => {
  const j = createJudge([{ midi: 60, time: 0 }, { midi: 62, time: 1 }], true);
  for (const t of [1, 1.05, 1.2]) j.feed(t, 65, t === 1);
  assert.deepEqual([j.index, j.errors], [0, 1]);
  play(j, 9, 60); play(j, 20, 62);
  assert.equal(j.index, 2);
  assert.equal(summarize(j.res, j.errors).score, 67);
});
