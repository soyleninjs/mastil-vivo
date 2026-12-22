// Teoría pura (sin DOM). Cuerda 1 = Mi aguda, cuerda 6 = Mi grave.
const FRETS = 19;
const OPEN = [null, 64, 59, 55, 50, 45, 40];
const NAT = [0, 2, 4, 5, 7, 9, 11];
const mod = (n, m) => ((n % m) + m) % m;
const midiOf = (s, f) => OPEN[s] + f;

// Nota escrita: l = letra (0 = Do), a = alteración
const pcOf = n => mod(NAT[n.l] + n.a, 12);
const SHARP = [], FLAT = [];
NAT.forEach((pc, l) => { SHARP[pc] = FLAT[pc] = { l, a: 0 }; });
NAT.forEach((pc, l) => {
  SHARP[mod(pc + 1, 12)] ??= { l, a: 1 };
  FLAT[mod(pc - 1, 12)] ??= { l, a: -1 };
});

// 'b3' → { n: 3, semi: 3 }
function parseDeg(d) {
  const n = +d.replace(/[b#]/g, '');
  const acc = (d.match(/#/g) || []).length - (d.match(/b/g) || []).length;
  return { n, semi: NAT[(n - 1) % 7] + 12 * Math.floor((n - 1) / 7) + acc };
}
function noteAt(root, d) {
  const { n, semi } = parseDeg(d), l = mod(root.l + n - 1, 7);
  return { l, a: mod(pcOf(root) + semi - NAT[l] + 6, 12) - 6 };
}
// Do♯ o Re♭: la que escriba la escala con menos alteraciones
function bestRoot(pc, degs) {
  const cost = r => degs.reduce((t, d) => t + Math.abs(noteAt(r, d).a), 0);
  return cost(FLAT[pc]) < cost(SHARP[pc]) ? FLAT[pc] : SHARP[pc];
}
// pc → { note, deg }
function spelling(pc, degs) {
  const root = bestRoot(pc, degs), map = {};
  degs.forEach(d => { const note = noteAt(root, d); map[pcOf(note)] = { note, deg: d }; });
  return map;
}

const SCALES = {
  pentam: ['Pentatónica menor', '1 b3 4 5 b7', 'rock, blues'],
  pentaM: ['Pentatónica mayor', '1 2 3 5 6', 'country, pop'],
  blues: ['Blues', '1 b3 4 b5 5 b7', 'callejera'],
  mayor: ['Mayor', '1 2 3 4 5 6 7', 'alegre'],
  menor: ['Menor natural', '1 2 b3 4 5 b6 b7', 'triste'],
  armonica: ['Menor armónica', '1 2 b3 4 5 b6 7', 'dramática'],
  melodica: ['Menor melódica', '1 2 b3 4 5 6 7', 'jazz'],
  dorico: ['Dórico', '1 2 b3 4 5 6 b7', 'funk, Santana'],
  frigio: ['Frigio', '1 b2 b3 4 5 b6 b7', 'flamenca, metal'],
  lidio: ['Lidio', '1 2 3 #4 5 6 7', 'soñadora'],
  mixolidio: ['Mixolidio', '1 2 3 4 5 6 b7', 'rock clásico'],
  locrio: ['Locrio', '1 b2 b3 4 b5 b6 b7', 'tensa'],
};
const CHORDS = {
  '': ['Mayor', '1 3 5'], m: ['Menor', '1 b3 5'], 7: ['Séptima', '1 3 5 b7'],
  maj7: ['Mayor 7', '1 3 5 7'], m7: ['Menor 7', '1 b3 5 b7'], 5: ['Power', '1 5'],
  sus2: ['Sus2', '1 2 5'], sus4: ['Sus4', '1 4 5'], dim: ['Disminuido', '1 b3 b5'],
  m7b5: ['Semidism.', '1 b3 b5 b7'], dim7: ['Dism. 7', '1 b3 b5 bb7'], aug: ['Aumentado', '1 3 #5'],
};
const degsOf = str => str.split(' ');

// Pone dedo a los trastes de una cuerda, dentro de una caja que empieza en `min`
function fingers(frets, min) {
  const on = frets.filter(f => f > 0), a = on[0], span = on.at(-1) - a;
  return frets.map(f => {
    if (!f) return 0;
    if (span > 3) return f === a ? 1 : f === on.at(-1) ? 4 : f - a > 2 ? 3 : 2;
    return Math.max(1, Math.min(a - min + 1, 4 - span)) + f - a;
  });
}
const withFingers = (notes, perString) => {
  const min = Math.max(1, Math.min(...notes.map(n => n.f)));
  for (let s = 6; s; s--) {
    const row = notes.filter(n => n.s === s);
    if (!row.length) continue;
    const own = Math.max(1, row[0].f);
    fingers(row.map(n => n.f), perString ? own : min).forEach((fin, i) => { row[i].fin = fin; });
  }
  return notes;
};

// Caja k de una escala: 2 notas por cuerda (pentas) o 3 (las de 7 notas)
function scaleBox(pc, key, k) {
  const base = degsOf(SCALES[key === 'blues' ? 'pentam' : key][1]);
  const nps = base.length === 7 ? 3 : 2, semis = base.map(d => parseDeg(d).semi);
  const f0 = mod(pc + semis[k] - 40, 12), out = [];
  for (let i = 0; i < 6 * nps; i++) {
    const j = k + i, s = 6 - Math.floor(i / nps);
    const midi = 40 + f0 - semis[k] + semis[j % base.length] + 12 * Math.floor(j / base.length);
    out.push({ s, f: midi - OPEN[s], deg: base[j % base.length] });
    if (key === 'blues' && base[j % base.length] === '4') out.push({ s, f: midi - OPEN[s] + 1, deg: 'b5' });
  }
  if (Math.min(...out.map(n => n.f)) < 0) out.forEach(n => { n.f += 12; });
  return withFingers(out, nps === 3);
}

// Arpegio en una posición, con la raíz en la cuerda 6 o 5
function arpeggio(pc, type, rootString) {
  const map = spelling(pc, degsOf(CHORDS[type][1]));
  let r = mod(pc - OPEN[rootString], 12);
  if (r < 2) r += 12;
  const best = new Map(), low = midiOf(rootString, r);
  for (let s = rootString; s; s--) for (let f = r - 1; f <= r + 3; f++) {
    const m = midiOf(s, f), hit = map[m % 12], old = best.get(m);
    if (m < low || !hit) continue;
    if (!old || Math.abs(f - r - 1) < Math.abs(old.f - r - 1)) best.set(m, { s, f, deg: hit.deg });
  }
  return withFingers([...best.keys()].sort((a, b) => a - b).map(m => best.get(m)));
}

// Formas de acorde: trastes y dedos de la cuerda 6 a la 1
const OPEN_CHORDS = `
C x32010 x32010|A x02220 x01230|G 320003 210003|E 022100 023100|D xx0232 xx0132
Am x02210 x02310|Em 022000 023000|Dm xx0231 xx0231|A7 x02020 x02030|E7 020100 020100
D7 xx0212 xx0213|G7 320001 320001|C7 x32310 x32410|B7 x21202 x21304|Cmaj7 x32000 x32000
Fmaj7 xx3210 xx3210|Amaj7 x02120 x02130|Dmaj7 xx0222 xx0111|Am7 x02010 x02010|Em7 020000 020000
Dm7 xx0211 xx0211|Dsus2 xx0230 xx0130|Dsus4 xx0233 xx0134|Asus2 x02200 x01200|Asus4 x02230 x01240
E5 022xxx 012xxx|A5 x022xx x012xx`.trim().split(/[|\n]/).map(x => {
  const [name, frets, fin] = x.split(' ');
  return { pc: NAT['CDEFGAB'.indexOf(name[0])], type: name.slice(1), frets, fin };
});
// Movibles, relativas al traste de la raíz: [cuerda raíz, trastes, dedos]
const X = null, MOVABLE = {
  '': [[6, [0, 2, 2, 1, 0, 0], '134211'], [5, [X, 0, 2, 2, 2, 0], 'x12341']],
  m: [[6, [0, 2, 2, 0, 0, 0], '134111'], [5, [X, 0, 2, 2, 1, 0], 'x13421']],
  7: [[6, [0, 2, 0, 1, 0, 0], '131211'], [5, [X, 0, 2, 0, 2, 0], 'x13141']],
  maj7: [[6, [0, X, 1, 1, 0, X], '1x342x'], [5, [X, 0, 2, 1, 2, 0], 'x13241']],
  m7: [[6, [0, 2, 0, 0, 0, 0], '131111'], [5, [X, 0, 2, 0, 1, 0], 'x13121']],
  5: [[6, [0, 2, 2, X, X, X], '134xxx'], [5, [X, 0, 2, 2, X, X], 'x134xx']],
  sus2: [[5, [X, 0, 2, 2, 0, 0], 'x13411']],
  sus4: [[6, [0, 2, 2, 2, 0, 0], '123411'], [5, [X, 0, 2, 2, 3, 0], 'x12341']],
  dim: [[5, [X, 0, 1, 2, 1, X], 'x1243x']],
  m7b5: [[5, [X, 0, 1, 0, 1, X], 'x1324x']],
  dim7: [[5, [X, 0, 1, -1, 1, X], 'x2314x']],
  aug: [[5, [X, 0, 3, 2, 2, X], 'x1423x']],
};
function voicings(pc, type) {
  const deg = spelling(pc, degsOf(CHORDS[type][1]));
  const build = (name, frets, fin) => ({
    name,
    mute: frets.flatMap((f, i) => (f === null ? [6 - i] : [])),
    notes: frets.flatMap((f, i) => (f === null ? [] : [{ s: 6 - i, f, fin: f ? +fin[i] : 0, deg: deg[midiOf(6 - i, f) % 12]?.deg }])),
  });
  const open = OPEN_CHORDS.filter(c => c.pc === pc && c.type === type)
    .map(c => build('Abierto', [...c.frets].map(x => (x === 'x' ? null : +x)), c.fin));
  return open.concat(MOVABLE[type].map(([s, shape, fin]) => {
    const r = mod(pc - OPEN[s], 12) || 12;
    return build(`Raíz en ${s}ª · traste ${r}`, shape.map(f => (f === null ? null : f + r)), fin);
  }));
}

// "cuerda:traste.dedo" + púa (d/u) o dedo derecho (P I M A) + efecto (h p s b v t m o)
const parseSeq = (str, d) => str.trim().split(/\s+/).map(x => {
  const [, s, f, fin, pick, fx] = x.match(/^(\d):(\d+)\.(\d)([duPIMA]?)([hpsbvtmo]?)$/);
  return { s: +s, f: +f, fin: +fin, pick, fx, d };
});
// Armónicos naturales: traste → semitonos sobre la cuerda al aire
const HARM = { 12: 12, 7: 19, 5: 24 };
const soundOf = n => (n.fx === 'o' ? OPEN[n.s] + HARM[n.f] : midiOf(n.s, n.f));
const alternate = (notes, d) => notes.map((n, i) => ({ ...n, d, pick: i % 2 ? 'u' : 'd' }));
const upDown = notes => notes.concat(notes.slice(1, -1).reverse());

const spiderUp = [6, 5, 4, 3, 2, 1].flatMap(s => [5, 6, 7, 8].map((f, i) => ({ s, f, fin: i + 1 })));
const spider = [...spiderUp, ...spiderUp.toReversed()];
const TECH = [
  { id: 'alterna', name: 'Púa alternada', tip: 'Abajo, arriba, abajo, arriba. Movimiento mínimo, muñeca suelta.', ex: [
    ['Una cuerda', parseSeq('3:5.1d 3:7.3u 3:8.4d 3:7.3u 3:5.1d 3:7.3u 3:8.4d 3:7.3u', .25)],
    ['Araña', alternate(spider, .25)],
    ['Cambio de cuerda', alternate(parseSeq('2:5.1 2:6.2 2:8.4 1:5.1 1:7.3 1:8.4 1:7.3 1:5.1 2:8.4 2:6.2 2:8.4 2:6.2'), 1 / 3)]] },
  { id: 'economia', name: 'Economy picking', tip: 'Al cambiar de cuerda, la púa sigue en la misma dirección.', ex: [
    ['Tres cuerdas', parseSeq('4:5.1d 4:7.2u 4:9.4d 3:5.1d 3:7.2u 3:9.4d 2:6.1d 2:8.2u 2:10.4d', 1 / 3)]] },
  { id: 'sweep', name: 'Sweep picking', tip: 'Una sola pasada, como barrer. Suelta cada nota al tocar la siguiente.', ex: [
    ['3 cuerdas · La m', parseSeq('3:5.1d 2:5.1d 1:5.1d 1:8.4h 1:5.1p 2:5.1u', 1 / 3)],
    ['5 cuerdas · Re', parseSeq('5:5.1d 5:9.4h 4:7.3d 3:7.3d 2:7.3d 1:5.1d 1:10.4h 1:5.1p 2:7.3u 3:7.3u 4:7.3u 5:9.4u', 1 / 3)]] },
  { id: 'ligado', name: 'Hammer-on y pull-off', tip: 'La púa toca una vez. Los demás sonidos los hacen tus dedos.', ex: [
    ['Hammer', parseSeq('3:5.1d 3:7.3h 2:5.1d 2:8.4h', .5)],
    ['Pull', parseSeq('2:8.4d 2:5.1p 3:7.3d 3:5.1p', .5)],
    ['Ida y vuelta', parseSeq('2:5.1d 2:6.2h 2:8.4h 2:6.2p', .25)]] },
  { id: 'slide', name: 'Slide', tip: 'Desliza sin soltar la presión.', ex: [
    ['Sube y baja', parseSeq('3:5.1d 3:7.1s 3:9.1d 3:7.1s', 1)]] },
  { id: 'bend', name: 'Bend', tip: 'Empuja la cuerda con tres dedos hasta igualar la nota meta.', ex: [
    ['Iguala la meta', parseSeq('2:5.1d 3:7.3db', 2)]] },
  { id: 'vibrato', name: 'Vibrato', tip: 'Gira la muñeca, no el dedo. Lento y parejo.', ex: [
    ['Nota larga', parseSeq('3:7.3dv 2:8.3dv', 2)]] },
  { id: 'tapping', name: 'Tapping', tip: 'T es la mano derecha: golpea el traste y jala al soltar.', ex: [
    ['Mi menor', parseSeq('2:12.5t 2:5.1p 2:8.4h', 1 / 3)]] },
  { id: 'mute', name: 'Palm mute', tip: 'Apoya el canto de la mano en el puente.', ex: [
    ['Motor', parseSeq('6:0.0dm 6:0.0dm 6:3.3d 6:0.0dm 6:0.0dm 6:5.3d 6:0.0dm 6:3.3d', .5)]] },
  { id: 'dedos', name: 'Arpegio con dedos', tip: 'P pulgar, I índice, M medio, A anular. Mantén el acorde de Do.', ex: [
    ['Do mayor', parseSeq('5:3.3P 3:0.0I 2:1.1M 1:0.0A 2:1.1M 3:0.0I', .5)]] },
  { id: 'armonico', name: 'Armónicos', tip: 'Roza la cuerda justo sobre el metal del traste, sin pisar.', ex: [
    ['12, 7 y 5', parseSeq('3:12.4do 2:12.4do 3:7.3do 2:7.3do 3:5.1do 2:5.1do', 1)]] },
];

const RHYTHM = [
  ['Redonda', 4, '1 · 2 · 3 · 4 (una nota)'], ['Blanca', 2, '1 · 3'], ['Negra', 1, '1 2 3 4'],
  ['Corchea', .5, '1 y 2 y 3 y 4 y'], ['Tresillo', 1 / 3, '1-ta-ta 2-ta-ta'], ['Semicorchea', .25, '1-e-y-a 2-e-y-a'],
];
const rhythmSeq = d => Array.from({ length: Math.round(4 / d) }, (_, i) => (
  { s: 3, f: 0, fin: 0, d, pick: d < 1 && i % 2 ? 'u' : 'd' }));

const INTERVALS = [['1', 'Unísono'], ['b2', '2ª menor'], ['2', '2ª mayor'], ['b3', '3ª menor'], ['3', '3ª mayor'], ['4', '4ª justa'],
  ['b5', 'Tritono'], ['5', '5ª justa'], ['b6', '6ª menor'], ['6', '6ª mayor'], ['b7', '7ª menor'], ['7', '7ª mayor'], ['8', 'Octava']];
const FIFTHS = Array.from({ length: 12 }, (_, i) => (i * 7) % 12);
const TRIADS = [['I', ''], ['ii', 'm'], ['iii', 'm'], ['IV', ''], ['V', ''], ['vi', 'm'], ['vii°', 'dim']];

if (typeof module !== 'undefined') module.exports = { FRETS, OPEN, SHARP, SCALES, CHORDS, TECH, RHYTHM, mod, midiOf, pcOf, degsOf, parseDeg, bestRoot, spelling, scaleBox, arpeggio, voicings, rhythmSeq, soundOf };
