// node --test
const { test } = require('node:test');
const assert = require('node:assert');
const T = require('./theory.js');
const pcs = [...Array(12).keys()];
const name = n => 'CDEFGAB'[n.l] + (n.a < 0 ? 'b'.repeat(-n.a) : '#'.repeat(n.a));
const spell = (pc, str) => Object.values(T.spelling(pc, T.degsOf(str))).map(x => name(x.note)).sort().join(' ');
const inNeck = n => n.f >= 0 && n.f <= T.FRETS;
const hand = n => n.fin >= (n.f ? 1 : 0) && n.fin <= 4;

test('escritura de notas', () => {
  assert.equal(spell(5, T.SCALES.mayor[1]), 'A Bb C D E F G');
  assert.equal(spell(1, T.SCALES.menor[1]), 'A B C# D# E F# G#');
  assert.equal(spell(8, T.SCALES.mayor[1]), 'Ab Bb C Db Eb F G');
});

test('cajas de escala: consecutivas, dentro del mástil y con dedos válidos', () => {
  for (const key in T.SCALES) for (const pc of pcs) {
    const degs = T.degsOf(T.SCALES[key][1]), semis = degs.map(d => T.mod(pc + T.parseDeg(d).semi, 12));
    const n = key === 'blues' ? 5 : degs.length;
    for (let k = 0; k < n; k++) {
      const box = T.scaleBox(pc, key, k), id = `${key} ${pc} ${k}`;
      box.forEach((x, i) => {
        assert(inNeck(x), `${id} traste ${x.f}`);
        assert(hand(x), `${id} dedo ${x.fin}`);
        const at = semis.indexOf(T.midiOf(x.s, x.f) % 12);
        assert.equal(degs[at], x.deg, id);
        if (i) assert.equal(at, (semis.indexOf(T.midiOf(box[i - 1].s, box[i - 1].f) % 12) + 1) % degs.length, `${id} salto`);
      });
    }
  }
  assert.equal(T.scaleBox(9, 'pentam', 0).map(n => n.f + '.' + n.fin).join(' '), '5.1 8.4 5.1 7.3 5.1 7.3 5.1 7.3 5.1 8.4 5.1 8.4');
});

test('arpegios sin huecos', () => {
  for (const type in T.CHORDS) if (type !== '5') for (const pc of pcs) for (const s of [6, 5]) {
    const degs = T.degsOf(T.CHORDS[type][1]), arp = T.arpeggio(pc, type, s);
    arp.forEach((x, i) => {
      assert(inNeck(x) && hand(x));
      assert.equal(x.deg, degs[i % degs.length], `${type} ${pc} cuerda ${s} nota ${i}`);
    });
  }
});

test('acordes: solo notas del acorde y todas las notas', () => {
  for (const type in T.CHORDS) for (const pc of pcs) for (const v of T.voicings(pc, type)) {
    const id = `${pc}${type} ${v.name}`;
    v.notes.forEach(n => { assert(inNeck(n) && hand(n), id); assert(n.deg, `${id} nota ajena en cuerda ${n.s}`); });
    const got = new Set(v.notes.map(n => n.deg));
    T.degsOf(T.CHORDS[type][1]).forEach(d => assert(got.has(d) || (d === '5' && got.size > 2), `${id} falta ${d}`)); // la 5ª se puede omitir en acordes de séptima
    assert.equal(v.notes[0].deg, '1', `${id} bajo`);
  }
});

test('técnicas y ritmo suman pulsos completos', () => {
  const whole = seq => { const t = seq.reduce((a, n) => a + n.d, 0); return Math.abs(t - Math.round(t)) < 1e-6; };
  T.TECH.forEach(t => t.ex.forEach(([n, seq]) => { assert(seq.every(inNeck), n); assert(whole(seq), `${t.id} ${n}`); }));
  T.RHYTHM.forEach(([n, d]) => assert(whole(T.rhythmSeq(d)), n));
  const [goal, bend] = T.TECH.find(t => t.id === 'bend').ex[0][1];
  assert.equal(T.soundOf(goal), T.soundOf(bend) + 2);
});
