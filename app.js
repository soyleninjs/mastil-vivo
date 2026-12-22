{
const $ = id => document.getElementById(id);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento: solo no se recuerda */ } };

const S = { // ajustes; se recuerdan entre visitas
  tab: 'ruta', names: 'do', label: 'note', bpm: 70, click: true,
  guitar: 'acustica', root: 9, song: 'aire', mode: 'ritmo', note: -1, notes: 'explorar', range: 5, nat: true, str: 0,
  scale: 'pentam', box: 0, chord: '', voice: 0, arp: 'm', arpS: 6,
  tech: 'alterna', ex: 0, theory: 'intervalos', iv: 7, build: '1 3 5', key: 0, fig: 3,
  ...load('mastil.ajustes', {}),
};
const mastery = load('mastil.dominio', {}); // 'cuerda-traste' → 0..3
const done = load('mastil.misiones', []);
let V = {}, G = null, M = null, run = 0, playing = '', turnAt = 0, timers = [];

/* ---------- nombres ---------- */
const NAMES = { do: ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'], c: [...'CDEFGAB'] };
const nm = n => NAMES[S.names][n.l] + accText(n.a);
const pcName = pc => nm([1, 6].includes(pc) ? SHARP[pc] : FLAT[pc]);
const both = pc => (SHARP[pc].a ? `${nm(SHARP[pc])} / ${nm(FLAT[pc])}` : nm(SHARP[pc]));
const noteOf = n => V.spell?.[soundOf(n) % 12]?.note ?? SHARP[soundOf(n) % 12];
const isNat = pc => !SHARP[pc].a;
const degText = d => d.replace(/b/g, '♭').replace(/#/g, '♯');

/* ---------- mástil ---------- */
const cells = {};
const neck = $('neck');
const fretCount = () => (S.guitar === 'electrica' ? 21 : FRETS);
function buildNeck() {
  const frets = fretCount();
  neck.dataset.frets = frets;
  for (const k in cells) delete cells[k];
  const w = Array.from({ length: frets }, (_, i) => `${(2 ** (-i / 14)).toFixed(3)}fr`);
  neck.style.gridTemplateColumns = `58px ${w.join(' ')}`;
  let h = '';
  for (let s = 1; s <= 6; s++) for (let f = 0; f <= frets; f++) {
    h += `<button class="cell" data-s="${s}" data-f="${f}" tabindex="${s === 6 && !f ? 0 : -1}" aria-label="Cuerda ${s}, traste ${f}" style="grid-area:${s}/${f + 1};--g:${1 + s * .55}px"><span class="dot"></span></button>`;
  }
  for (const f of [3, 5, 7, 9, 15, 17, 19, 21].filter(f => f <= frets)) h += `<i class="inlay" style="grid-area:3/${f + 1}/5"></i>`;
  h += `<i class="inlay" style="grid-area:2/13"></i><i class="inlay" style="grid-area:5/13"></i>`;
  for (let f = 0; f <= frets; f++) h += `<span class="fnum" style="grid-column:${f + 1}">${f || 'aire'}</span>`;
  neck.innerHTML = h;
  neck.querySelectorAll('.cell').forEach(c => { cells[`${c.dataset.s}-${c.dataset.f}`] = c; });
}
const key = n => `${n.s}-${n.f}`;
const everywhere = fn => { // recorre el mástil y arma los puntos que fn acepte
  const d = {};
  for (const k in cells) { const [s, f] = k.split('-').map(Number), r = fn(s, f, midiOf(s, f) % 12); if (r) d[k] = r; }
  return d;
};
const mapDots = (spell, cls = '') => everywhere((s, f, pc) => spell[pc] && { deg: spell[pc].deg, cls: cls || (spell[pc].deg === '1' ? 'root' : '') });
const seqDots = seq => Object.fromEntries(seq.map(n => [key(n), { deg: n.deg, fin: n.fin, cls: n.deg === '1' ? 'root' : '' }]));

function dotText(k, d) {
  if (d.txt !== undefined) return d.txt;
  if (d.cls !== 'ghost' && S.label === 'fin' && d.fin !== undefined) return d.fin === 5 ? 'T' : d.fin;
  if (S.label === 'deg' && d.deg) return degText(d.deg);
  const [s, f] = k.split('-').map(Number);
  return nm(noteOf({ s, f }));
}
function setCell(k, d) {
  const fin = d && d.cls !== 'ghost' && d.fin >= 1 && d.fin <= 4 ? `f${d.fin}` : '';
  cells[k].className = `cell ${d?.cls || ''} ${fin}`;
  cells[k].firstChild.textContent = d ? dotText(k, d) : '';
}
function paint() {
  for (const k in cells) setCell(k, V.dots?.[k]);
  neck.querySelectorAll('.bar').forEach(b => b.remove());
  const b = V.bar;
  if (b) neck.insertAdjacentHTML('beforeend', `<i class="bar" style="grid-area:${b.a}/${b.f + 1}/${b.z + 1}"></i>`);
}
const smooth = matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth';
function reveal(ks) { // centra la zona activa cuando el mástil no cabe
  const box = $('neckScroll'), cs = ks.map(k => cells[k]).filter(Boolean);
  if (!cs.length || box.scrollWidth <= box.clientWidth) return;
  const a = Math.min(...cs.map(c => c.offsetLeft)), z = Math.max(...cs.map(c => c.offsetLeft + c.offsetWidth));
  if (cs.length === 1 && a > box.scrollLeft + 20 && z < box.scrollLeft + box.clientWidth - 20) return;
  box.scrollTo({ left: (a + z - box.clientWidth) / 2, behavior: smooth });
}
function flash(k, cls, txt, ms = 450) {
  setCell(k, { ...V.dots?.[k], ...(txt !== undefined && { txt }), cls });
  timers.push(setTimeout(() => setCell(k, V.dots?.[k]), ms));
}

/* ---------- lectura: nota, pentagrama, manos ---------- */
const say = (big, small = '') => { $('big').textContent = big; $('small').textContent = small; };
const PICK = { d: 'púa ↓', u: 'púa ↑', P: 'pulgar', I: 'índice', M: 'medio', A: 'anular' };
const FXN = { h: 'hammer-on', p: 'pull-off', b: 'empuja un tono', s: 'desliza', v: 'vibrato', t: 'tapping', m: 'palm mute', o: 'armónico' };
function drawHand(fin) {
  $('hand').innerHTML = handSVG(fin);
  $('handName').textContent = fin ? (fin < 5 ? `Dedo ${fin} · ${FINGERS[fin][0]}` : 'Mano derecha') : 'Mano izquierda';
  $('handName').style.color = FINGERS[fin]?.[1] || '';
}
function drawPick(s, stroke) {
  lastStroke = [s, stroke];
  handSide($('pick'), s, stroke);
}
let lastStroke = [];
function readout(n, extra) {
  const parts = [`Cuerda ${n.s}`, n.f ? `traste ${n.f}` : 'al aire'];
  if (n.fin && n.fin < 5) parts.push(`dedo ${n.fin}`);
  if (n.pick) parts.push(PICK[n.pick]);
  if (n.fx) parts.push(FXN[n.fx]);
  say(V.spell || !SHARP[soundOf(n) % 12].a ? nm(noteOf(n)) : both(soundOf(n) % 12), extra || parts.join(' · '));
  $('mini').innerHTML = miniStaff(soundOf(n), noteOf(n));
  drawHand(n.fin); drawPick(n.s, n.pick);
}

/* ---------- reproductor ---------- */
function stop() {
  endGame(false);
  run++; playing = '';
  timers.forEach(clearTimeout); timers = [];
  if (ctx) silence();
  syncPlayer();
}
function syncPlayer() {
  document.querySelectorAll('[data-play]').forEach(b => {
    b.setAttribute('aria-pressed', b.dataset.play === playing);
    b.textContent = b.dataset.play === playing ? 'Detener' : b.dataset.label;
  });
}
function mark(i, cls = 'target') {
  const n = V.seq[i];
  paint();
  setCell(key(n), { ...V.dots?.[key(n)], fin: n.fin, deg: n.deg, cls, ...(n.fin === 5 && { txt: 'T' }) });
  reveal([key(n)]);
  readout(n);
  const c = $('cur');
  if (!c) return;
  c.setAttribute('x', scoreX(i) - 19);
  const box = $('score');
  if (scoreX(i) < box.scrollLeft + 60 || scoreX(i) > box.scrollLeft + box.clientWidth - 90) box.scrollTo({ left: scoreX(i) - 90, behavior: smooth });
}
function listen() {
  stop(); audio();
  playing = 'listen'; syncPlayer();
  const me = run, seq = V.seq;
  let t = ctx.currentTime + .15, i = 0, beat = 0, from;
  const tick = () => {
    if (me !== run) return;
    if (t < ctx.currentTime) t = ctx.currentTime + .05; // la pestaña estuvo dormida
    const n = seq[i], q = 60 / S.bpm, k = i, wait = (t - ctx.currentTime) * 1000;
    pluck(n, t, n.d * q, from);
    if (S.click) for (let b = Math.ceil(beat - 1e-6); b < beat + n.d - 1e-6; b++) click(t + (b - beat) * q, b % 4 === 0);
    timers = timers.slice(-8);
    timers.push(setTimeout(() => me === run && mark(k), wait));
    from = soundOf(n); beat += n.d; t += n.d * q; i = (i + 1) % seq.length;
    timers.push(setTimeout(tick, Math.max(0, (t - ctx.currentTime) * 1000 - 100)));
  };
  tick();
}
function turn() {
  stop(); audio();
  playing = 'turn'; turnAt = 0; syncPlayer(); mark(0);
}
function turnHit(s, f) {
  const n = V.seq[turnAt], k = `${s}-${f}`;
  if (key(n) !== k) {
    pluck({ s, f });
    flash(k, 'bad', nm(SHARP[midiOf(s, f) % 12]));
    return;
  }
  pluck(n, 0, 1, turnAt ? soundOf(V.seq[turnAt - 1]) : 0);
  if (++turnAt < V.seq.length) return mark(turnAt);
  playing = ''; syncPlayer(); paint();
  if (V.chord) timers.push(setTimeout(() => strum(V.chord), 450));
  say('¡Completo!', 'Ahora escúchalo y tócalo en tu guitarra');
  if (M && MISSIONS[M.i][2].turn) finishMission();
}
function strumChord(notes) { stop(); strum(notes); notes.forEach(n => flash(key(n), 'target', undefined, 500)); }

function showChord(pc, type, v = voicings(pc, type)[0]) {
  V.spell = spelling(pc, degsOf(CHORDS[type][1]));
  V.dots = seqDots(v.notes);
  v.mute.forEach(s => { V.dots[`${s}-0`] = { txt: '✕', cls: 'mutex' }; });
  const one = v.notes.filter(n => n.fin === 1), f = one[0]?.f;
  V.bar = one.length > 1 && one.every(n => n.f === f) ? { f, a: Math.min(...one.map(n => n.s)), z: Math.max(...one.map(n => n.s)) } : null;
  V.chord = v.notes;
  paint();
}
const chordName = (pc, type) => nm(bestRoot(pc, degsOf(CHORDS[type][1]))) + ({ dim: '°', dim7: '°7', aug: '+', m7b5: 'm7♭5' }[type] ?? type);
function progression(steps) {
  stop(); audio();
  playing = 'prog'; syncPlayer();
  const me = run, chords = keyChords(S.key);
  let i = 0;
  const next = () => {
    if (me !== run) return;
    const c = chords[steps[Math.floor(i / 2) % steps.length]];
    showChord(c.pc, c.type);
    strum(V.chord);
    say(chordName(c.pc, c.type), `Grado ${c.rn}`);
    reveal(V.chord.map(key));
    i++;
    timers = [setTimeout(next, 120000 / S.bpm)];
  };
  next();
}
const keyChords = pc => TRIADS.map(([rn, type], i) => ({ rn, type, pc: (pc + NAT[i]) % 12 }));

/* ---------- juegos ---------- */
const GAMES = {
  busca: 'Búscala', nombra: 'Nómbrala', lee: 'Léela', oido: 'De oído',
};
const EAR_EASY = [4, 5, 7, 12];
function newGame() { G = { ok: 0, total: 0, streak: 0 }; question(); }
function pickSpot() {
  const pool = [];
  for (const k in cells) {
    const [s, f] = k.split('-').map(Number);
    if (f > S.range || (S.str && s !== S.str) || (S.nat && !isNat(midiOf(s, f) % 12)) || k === G.last) continue;
    for (let w = 4 - (mastery[k] || 0); w > 0; w--) pool.push({ s, f }); // lo que más fallas sale más
  }
  return pool[Math.floor(Math.random() * pool.length)];
}
function question() {
  const kind = S.notes;
  V.dots = {}; V.spell = null; V.bar = null; G.lock = false;
  drawHand(); drawPick(); $('mini').innerHTML = staff(120, 72);
  if (kind === 'oido') {
    const ivs = S.nat ? EAR_EASY : INTERVALS.map((_, i) => i).slice(1);
    G.iv = ivs[Math.floor(Math.random() * ivs.length)];
    G.a = { s: 5, f: 2 + Math.floor(Math.random() * 6) };
    const m = midiOf(5, G.a.f) + G.iv, s = G.iv > 7 ? 3 : G.iv > 3 ? 4 : 5;
    G.b = { s, f: m - OPEN[s] };
    V.dots = { [key(G.a)]: { cls: 'root' } };
    say('¿Qué distancia oyes?', 'Dos notas, un intervalo');
    paint(); reveal([key(G.a)]); syncGame();
    if (ctx) hearInterval();
    return;
  }
  const q = G.q = pickSpot(), pc = midiOf(q.s, q.f) % 12;
  G.last = key(q);
  if (kind === 'busca') say(`Busca ${both(pc)}`, `En la cuerda ${q.s}${S.range < 12 ? `, entre 0 y ${S.range}` : ''}`);
  if (kind === 'nombra') { V.dots = { [key(q)]: { txt: '?', cls: 'target' } }; say('¿Qué nota es?', `Cuerda ${q.s} · ${q.f ? `traste ${q.f}` : 'al aire'}`); }
  if (kind === 'lee') { say('Toca esta nota', 'Léela en el pentagrama y písala en el mástil'); $('mini').innerHTML = miniStaff(midiOf(q.s, q.f), SHARP[pc]); }
  paint(); syncGame();
  if (kind === 'nombra') reveal([key(q)]);
  else reveal(['6-0', `6-${S.range}`]);
  if (ctx) pluck(q, ctx.currentTime + .1);
}
function hearInterval() {
  audio();
  pluck(G.a, ctx.currentTime + .05); pluck(G.b, ctx.currentTime + .75);
}
function answer(ok, spot, msg) {
  G.lock = true; G.total++;
  G.ok += ok; G.streak = ok ? G.streak + 1 : 0;
  if (spot) {
    const k = key(spot);
    mastery[k] = Math.max(0, Math.min(3, (mastery[k] || 0) + (ok ? 1 : -1)));
    save('mastil.dominio', mastery);
    V.dots = { ...V.dots, [k]: { cls: 'target' } }; paint(); reveal([k]);
  }
  say(ok ? ['¡Eso!', '¡Bien!', '¡Exacto!'][G.total % 3] : 'Casi', msg);
  syncGame();
  if (M && G.streak >= MISSIONS[M.i][2].goal) return finishMission();
  const me = run;
  timers.push(setTimeout(() => me === run && question(), ok ? 900 : 2200));
}
function gameHit(s, f) {
  pluck({ s, f });
  const pc = midiOf(s, f) % 12, q = G.q, kind = S.notes;
  if (G.lock || kind === 'oido') return;
  if (kind === 'nombra') { say('¿Qué nota es?', 'Responde con los botones de abajo'); return; }
  const want = midiOf(q.s, q.f);
  const ok = kind === 'busca' ? s === q.s && pc === want % 12 : midiOf(s, f) === want;
  if (!ok) { V.dots[`${s}-${f}`] = { cls: 'bad' }; }
  answer(ok, ok ? { s, f } : q, ok ? `${both(pc)} · cuerda ${s}, traste ${f}` : `Pisaste ${both(pc)}. Era ${both(want % 12)} en el traste ${q.f} de la cuerda ${q.s}`);
}
function syncGame() {
  const el = $('marks');
  if (el) el.textContent = `Racha ${G.streak} · ${G.ok} de ${G.total}`;
  const m = $('mprog');
  if (m && MISSIONS[M.i][2].goal) m.textContent = `${G.streak} de ${MISSIONS[M.i][2].goal} seguidas`;
}

/* ---------- misiones ---------- */
const MISSIONS = [ // [título, para qué, estado inicial + meta]
  ['Cuerdas al aire', 'Los seis nombres', { tab: 'notas', notes: 'busca', range: 0, nat: true, str: 0, goal: 6 }],
  ['Primeras notas', 'Naturales, trastes 0 a 3', { tab: 'notas', notes: 'busca', range: 3, nat: true, str: 0, goal: 8 }],
  ['La araña', 'Un dedo por traste', { tab: 'tecnica', tech: 'alterna', ex: 1, turn: true }],
  ['Mi menor', 'Tu primer acorde', { tab: 'acordes', root: 4, chord: 'm', voice: 0, turn: true }],
  ['Sol mayor', 'Abre la mano', { tab: 'acordes', root: 7, chord: '', voice: 0, turn: true }],
  ['Do mayor', 'Una escalera', { tab: 'acordes', root: 0, chord: '', voice: 0, turn: true }],
  ['Re mayor', 'Un triángulo', { tab: 'acordes', root: 2, chord: '', voice: 0, turn: true }],
  ['Corcheas', 'Uno y dos y', { tab: 'teoria', theory: 'ritmo', fig: 3, turn: true }],
  ['Leer partitura', 'Del pentagrama al traste', { tab: 'notas', notes: 'lee', range: 3, nat: true, str: 0, goal: 6 }],
  ['Púa alternada', 'Abajo, arriba', { tab: 'tecnica', tech: 'alterna', ex: 0, turn: true }],
  ['Pentatónica 1', 'La caja del rock, en La', { tab: 'escalas', root: 9, scale: 'pentam', box: 0, turn: true }],
  ['Oído', 'Tercera, cuarta, quinta, octava', { tab: 'notas', notes: 'oido', nat: true, goal: 6 }],
  ['Ligados', 'Hammer-on y pull-off', { tab: 'tecnica', tech: 'ligado', ex: 2, turn: true }],
  ['Fa con cejilla', 'El muro de todos', { tab: 'acordes', root: 5, chord: '', voice: 0, turn: true }],
  ['Todo el mástil', 'Naturales, trastes 0 a 12', { tab: 'notas', notes: 'nombra', range: 12, nat: true, str: 0, goal: 10 }],
  ['Escala mayor', 'Tres notas por cuerda, en Sol', { tab: 'escalas', root: 7, scale: 'mayor', box: 0, turn: true }],
  ['Pentatónica 2', 'Conecta con la caja 1', { tab: 'escalas', root: 9, scale: 'pentam', box: 1, turn: true }],
  ['Bend', 'Afina con el dedo', { tab: 'tecnica', tech: 'bend', ex: 0, turn: true }],
  ['Arpegio de La menor', 'El acorde, nota por nota', { tab: 'arpegios', root: 9, arp: 'm', arpS: 6, turn: true }],
  ['Sweep de 3 cuerdas', 'Una sola barrida', { tab: 'tecnica', tech: 'sweep', ex: 0, turn: true }],
  ['Tapping', 'Dos manos al mástil', { tab: 'tecnica', tech: 'tapping', ex: 0, turn: true }],
  ['Sweep de 5 cuerdas', 'Jefe final', { tab: 'tecnica', tech: 'sweep', ex: 1, turn: true }],
];
const nextMission = () => { const i = MISSIONS.findIndex((_, k) => !done.includes(k)); return i < 0 ? 0 : i; };
function startMission(i) {
  const { goal, turn: t, ...st } = MISSIONS[i][2];
  M = { i, won: false };
  audio();
  Object.assign(S, st); render();
  if (t) turn();
  scrollTo({ top: 0, behavior: smooth });
}
function finishMission() {
  M.won = true;
  if (!done.includes(M.i)) { done.push(M.i); save('mastil.misiones', done); }
  say('¡Misión lograda!', MISSIONS[M.i][0]);
  $('mission').innerHTML = missionBar();
}
function missionBar() {
  if (!M) return '';
  const [t, , { goal }] = MISSIONS[M.i];
  return `<div class="mission"><b>${t}</b><span id="mprog">${M.won ? 'Lograda' : goal ? `0 de ${goal} seguidas` : 'Pisa las notas que brillan'}</span>${M.won ? `<button class="go" data-do="mission" data-v="${M.i + 1 < MISSIONS.length ? M.i + 1 : 0}">Siguiente misión</button>` : ''}</div>`;
}

/* ---------- piezas de interfaz ---------- */
const chip = (k, v, label) => `<button class="chip" data-set="${k}" data-v="${v}" aria-pressed="${String(S[k]) === String(v)}">${label}</button>`;
const chips = (k, list, title = '') => `<div class="row" role="group" aria-label="${title || k}">${title && `<span>${title}</span>`}${list.map(([v, l]) => chip(k, v, l)).join('')}</div>`;
const roots = (k = 'root') => chips(k, SHARP.map((_, pc) => [pc, pcName(pc)]), 'Raíz');
const playBtn = (id, label, alt = '') => `<button class="go ${alt}" data-play="${id}" data-label="${label}">${label}</button>`;
const tempo = () => `<label>Velocidad <input type="range" id="bpm" min="30" max="200" step="2" value="${S.bpm}"> <output id="bpmv">${S.bpm}</output></label>`;
const player = (extra = '') => `<div class="player">${playBtn('listen', 'Escuchar')}${playBtn('turn', 'Tu turno', 'alt')}${extra}${tempo()}<label><input type="checkbox" id="click" ${S.click ? 'checked' : ''}> Metrónomo</label><button class="chip" data-do="withGuitar">Con mi guitarra</button></div><div class="scroll" id="score">${score(V.seq, noteOf)}</div>`;

/* ---------- secciones ---------- */
const naturals = (() => { // Do mayor en primera posición, para leer la partitura
  const o = [];
  for (let s = 6; s; s--) for (let f = 0; f <= 3; f++) if (isNat(midiOf(s, f) % 12) && !(s === 3 && f > 2)) o.push({ s, f, fin: f, d: 1 });
  return o;
})();
const STRINGS = [[0, 'Todas'], ...[6, 5, 4, 3, 2, 1].map(s => [s, `${s}ª`])];
/* ---------- tocar con micrófono ---------- */
const history = load('mastil.pista', []); // { id, score, date }
let custom = null; // ejercicio enviado desde otra sección
const P = { live: null, result: null };
const songNotes = () => (S.song === 'custom' && custom ? custom : (SONGS.find(x => x[0] === S.song) || SONGS[0]))[2]()
  .map((n, i) => ({ ...n, pick: n.pick ?? (i % 2 ? 'u' : 'd') }));
function endGame(save_ = true) {
  if (!P.live) return;
  const { judge, raf } = P.live;
  cancelAnimationFrame(raf); stopMic(); P.live = null;
  if (!save_) return;
  const r = summarize(judge.res, judge.errors);
  r.notes = judge.res;
  P.result = r;
  history.push({ id: S.song, score: r.score, date: new Date().toLocaleDateString('es') });
  save('mastil.pista', history.slice(-200));
  render();
  $('tuner').textContent = `${r.score >= 90 ? '¡Tremendo!' : r.score >= 70 ? '¡Muy bien!' : 'Buen intento'} ${r.score} de 100`;
  $('result').scrollIntoView({ block: 'nearest', behavior: smooth });
}
async function startGame() {
  stop(); audio();
  const seq = songNotes(), q = 60 / S.bpm, wait = S.mode === 'ritmo';
  let beat = 0;
  const times = seq.map(n => { const t = beat * q; beat += n.d; return t; });
  const notes = seq.map((n, i) => ({ midi: soundOf(n) + (n.fx === 'b' ? 2 : 0), time: times[i] }));
  const live = { seq, notes, wait, q, judge: createJudge(notes, wait), heard: null, vol: 0, shown: -1, t0: 0, raf: 0, total: beat, tick: -4 };
  try {
    await startMic((t, midi, onset, vol) => {
      if (P.live !== live) return;
      live.heard = midi; live.vol = vol;
      if (t >= live.t0 - .3) live.judge.feed(t - live.t0 - .08, midi, onset); // shortcut: latencia fija de 80 ms, calibrar si el tiempo sale corrido
      if (live.judge.index >= seq.length) setTimeout(() => P.live === live && endGame(), 400);
    });
  } catch (e) {
    $('tuner').textContent = e.name === 'NotAllowedError' ? 'Da permiso al micrófono y vuelve a intentar' : 'No encontré micrófono';
    return;
  }
  if (S.tab !== 'tocar') return stopMic();
  P.result = null; P.live = live;
  live.t0 = ctx.currentTime + (wait ? .3 : 4 * q);
  $('result').innerHTML = '';
  $('gameBtn').textContent = 'Detener';
  frame(live);
}
function frame(live) {
  if (P.live !== live) return;
  const i = live.judge.index, n = live.seq[i];
  let now = ctx.currentTime - live.t0 - .08;
  if (live.wait) { // la pista se desliza hasta la nota pendiente y ahí espera
    const goal = live.notes[Math.min(i, live.notes.length - 1)].time;
    live.pos = (live.pos ?? goal) + (goal - (live.pos ?? goal)) * .2;
    now = live.pos;
  }
  // el metrónomo se programa poco a poco para que "Detener" lo calle
  while (!live.wait && live.tick < (S.click ? live.total : 0) && live.t0 + live.tick * live.q < ctx.currentTime + .15) {
    click(Math.max(ctx.currentTime, live.t0 + live.tick * live.q), live.tick % 4 === 0); live.tick++;
  }
  drawTrack(live.seq, live.notes, live.judge.res, now, live.q);
  if (n && i !== live.shown) { live.shown = i; mark(i); }
  const h = live.heard, near = h === null ? null : Math.round(h);
  $('tuner').textContent = near === null ? (live.vol > .006 ? '…' : 'Toca tu guitarra') : `Oigo ${pcName(near % 12)}  ${Math.round((h - near) * 100) >= 0 ? '+' : ''}${Math.round((h - near) * 100)}¢`;
  $('level').style.width = `${Math.min(100, live.vol * 600)}%`;
  $('tally').textContent = `${live.judge.res.filter(r => r?.ok).length} de ${live.seq.length}`;
  if (!live.wait && now < 0) $('tally').textContent = `Entra en ${Math.ceil(-now / live.q)}`;
  live.raf = requestAnimationFrame(() => frame(live));
}
function drawTrack(seq, notes, res, now, q) {
  const c = $('track');
  if (!c) return;
  const dpr = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
  if (c.width !== w * dpr) { c.width = w * dpr; c.height = h * dpr; }
  const g = c.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const lane = s => 16 + (s - 1) * (h - 32) / 5, hitX = Math.min(110, w * .22), px = 110 / q; // un pulso = 110 px
  g.strokeStyle = '#a08c78'; g.lineWidth = 1;
  for (let s = 1; s <= 6; s++) { g.beginPath(); g.moveTo(0, lane(s)); g.lineTo(w, lane(s)); g.stroke(); }
  g.fillStyle = '#8ff0d2'; g.fillRect(hitX - 2, 0, 4, h);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 15px Outfit, system-ui';
  seq.forEach((n, i) => {
    const x = hitX + (notes[i].time - now) * px, y = lane(n.s), len = n.d * 110 - 34;
    if (x < -120 || x > w + 40) return;
    const color = res[i] ? (res[i].ok ? '#2fbf71' : '#ff5b43') : FINGERS[n.fin]?.[1] || '#fbeed9';
    g.fillStyle = color;
    g.globalAlpha = .35; g.fillRect(x, y - 3, len, 6); g.globalAlpha = 1;
    g.beginPath(); g.arc(x, y, 14, 0, 7); g.fill();
    g.fillStyle = '#21130f';
    g.fillText(res[i] ? (res[i].ok ? '✓' : '✕') : n.f, x, y + 1);
  });
}
function resultHTML() {
  const r = P.result, past = history.filter(x => x.id === S.song);
  const bars = past.length ? `<h2>Tu progreso</h2><div class="bars">${past.slice(-12).map(x => `<div><i style="height:${Math.max(3, x.score)}px"></i>${x.score}</div>`).join('')}</div><p>Mejor: ${Math.max(...past.map(x => x.score))} · ${past.length} intento${past.length > 1 ? 's' : ''}</p>` : '';
  if (!r) return bars;
  const bad = r.notes.map((x, i) => (x?.ok ? null : i)).filter(i => i !== null);
  const seq = songNotes(), miss = [...new Set(bad.map(i => `${pcName(soundOf(seq[i]) % 12)} (cuerda ${seq[i].s}, traste ${seq[i].f})`))];
  const stats = [['Puntaje', r.score], ['Notas', `${r.hits}/${r.total}`], ['Afinación', `±${r.cents}¢`],
    S.mode === 'ritmo' ? ['Errores', r.errors] : ['Ritmo', Math.abs(r.dt) < 40 ? 'a tiempo' : `${Math.abs(r.dt)} ms ${r.dt > 0 ? 'tarde' : 'antes'}`]];
  return `<div class="stats">${stats.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>${miss.length ? `<p>A practicar: ${miss.slice(0, 5).join(' · ')}</p>` : ''}${bars}`;
}

const TABS = {
  tocar: ['Tocar', () => {
    const list = [...(custom ? [custom] : []), ...SONGS];
    if (!list.some(x => x[0] === S.song)) S.song = 'aire';
    const seq = songNotes();
    V = { seq, dots: seqDots(seq) };
    say('Toca tu guitarra', 'La página te escucha y te califica');
    return `<div class="hud"><b id="tuner">Micrófono apagado</b><span class="meter"><i id="level"></i></span><span id="tally">${seq.length} notas</span></div>
    <canvas id="track" role="img" aria-label="Pista de notas: cada círculo es una cuerda y un traste"></canvas>
    <div class="player"><button class="go" data-do="game" id="gameBtn">Empezar</button>${tempo()}<label><input type="checkbox" id="click" ${S.click ? 'checked' : ''}> Metrónomo (usa audífonos)</label></div>
    ${chips('mode', [['ritmo', 'A tu ritmo'], ['tiempo', 'A tiempo']], 'Modo')}${chips('song', list.map(x => [x[0], x[1]]), 'Pista')}<div id="result">${resultHTML()}</div>`;
  }],
  ruta: ['Ruta', () => {
    const n = nextMission();
    V = { dots: everywhere((s, f, pc) => f <= 12 && isNat(pc) && { cls: 'ghost' }) };
    say('Pisa cualquier traste', 'Cada uno suena y te dice su nombre');
    return `<div class="player"><button class="go" data-do="mission" data-v="${n}">${done.length ? 'Continuar' : 'Empezar'}: ${MISSIONS[n][0]}</button><span class="score">${done.length} de ${MISSIONS.length}</span></div>
    <ol class="path">${MISSIONS.map(([t, d], i) => `<li><button data-do="mission" data-v="${i}" class="${done.includes(i) ? 'done' : i === n ? 'next' : ''}"><i>${done.includes(i) ? '✓' : i + 1}</i><span>${t}<small>${d}</small></span></button></li>`).join('')}</ol>`;
  }],
  notas: ['Notas', () => {
    const top = chips('notes', [['explorar', 'Explorar'], ...Object.entries(GAMES), ['mapa', 'Mi mapa']]);
    if (S.notes === 'explorar') {
      const one = S.note >= 0, only = pc => (one ? pc === S.note : S.str || isNat(pc)); // una cuerda sola se recorre completa
      V = { dots: everywhere((s, f, pc) => only(pc) && (!S.str || s === S.str) && { cls: one ? 'root' : '' }), seq: naturals };
      if (one || S.str) V.seq = Object.keys(V.dots).map(k => { const [s, f] = k.split('-').map(Number); return { s, f, d: 1 }; }).sort((a, b) => soundOf(a) - soundOf(b) || b.s - a.s);
      say(one ? both(S.note) : S.str ? `Cuerda ${S.str}, traste por traste` : 'Notas naturales', one ? 'Escucha: misma nota, distinta altura' : S.str ? 'Cada traste sube medio tono' : 'Mi-Fa y Si-Do van juntas; las demás, a dos trastes');
      return top + chips('note', [[-1, one || !S.str ? 'Naturales' : 'Todas'], ...SHARP.map((_, pc) => [pc, both(pc)])], 'Nota') + chips('str', STRINGS, 'Cuerda') + player();
    }
    if (S.notes === 'mapa') {
      const keys = Object.keys(cells).filter(k => +k.split('-')[1] <= 12), got = keys.filter(k => mastery[k] === 3).length;
      V = { dots: Object.fromEntries(keys.map(k => [k, { cls: `m${mastery[k] || 0}` }])) };
      say(`${Math.round(got / keys.length * 100)}% dominado`, 'Café: nuevo. Verde: tres aciertos');
      return top + `<p class="score">${got} de ${keys.length} posiciones</p>`;
    }
    V = {};
    const ear = S.notes === 'oido', opts = ear ? (S.nat ? EAR_EASY : INTERVALS.map((_, i) => i).slice(1)).map(i => [i, INTERVALS[i][1]])
      : S.notes === 'nombra' ? SHARP.map((_, pc) => [pc, both(pc)]).filter(([pc]) => !S.nat || isNat(pc)) : [];
    return top + (opts.length ? `<div class="row" id="answers">${opts.map(([v, l]) => `<button class="chip" data-do="answer" data-v="${v}">${l}</button>`).join('')}</div>` : '')
      + `<div class="player"><button class="go" data-do="hear">Escuchar otra vez</button><p class="score" id="marks"></p></div>`
      + (M ? '' : (ear ? '' : chips('range', [[0, 'Al aire'], [3, '0 a 3'], [5, '0 a 5'], [12, '0 a 12']], 'Trastes') + chips('str', STRINGS, 'Cuerda'))
      + chips('nat', [[true, ear ? 'Fácil' : 'Naturales'], [false, ear ? 'Los 12' : 'Con ♯ y ♭']], 'Nivel'));
  }],
  escalas: ['Escalas', () => {
    const degs = degsOf(SCALES[S.scale][1]), n = S.scale === 'blues' ? 5 : degs.length;
    if (S.box >= n) S.box = 0;
    const box = scaleBox(S.root, S.scale, S.box);
    V = { spell: spelling(S.root, degs), seq: alternate(upDown(box), .5) };
    V.dots = { ...mapDots(V.spell, 'ghost'), ...seqDots(box) };
    say(`${nm(V.spell[S.root].note)} ${SCALES[S.scale][0].toLowerCase()}`, degs.map(d => nm(noteAt(V.spell[S.root].note, d))).join('  '));
    return roots() + chips('scale', Object.entries(SCALES).map(([k, v]) => [k, `${v[0]}<small>${v[2]}</small>`]), 'Escala')
      + chips('box', Array.from({ length: n }, (_, i) => [i, i + 1]), 'Posición') + player();
  }],
  acordes: ['Acordes', () => {
    const vs = voicings(S.root, S.chord);
    if (S.voice >= vs.length) S.voice = 0;
    V = {};
    showChord(S.root, S.chord, vs[S.voice]);
    V.seq = V.chord.map(n => ({ ...n, d: 1 }));
    say(chordName(S.root, S.chord), degsOf(CHORDS[S.chord][1]).map(d => nm(noteAt(V.spell[S.root].note, d))).join('  '));
    return roots() + chips('chord', Object.entries(CHORDS).sort((a, b) => (a[0] === '' ? -1 : b[0] === '' ? 1 : 0)).map(([k, v]) => [k, v[0]]), 'Tipo') + chips('voice', vs.map((v, i) => [i, v.name]), 'Forma')
      + player('<button class="go alt" data-do="strum">Rasguear</button>');
  }],
  arpegios: ['Arpegios', () => {
    const degs = degsOf(CHORDS[S.arp][1]), arp = arpeggio(S.root, S.arp, S.arpS);
    V = { spell: spelling(S.root, degs), seq: alternate(upDown(arp), .5) };
    V.dots = { ...mapDots(V.spell, 'ghost'), ...seqDots(arp) };
    say(`Arpegio ${chordName(S.root, S.arp)}`, degs.map(d => nm(noteAt(V.spell[S.root].note, d))).join('  '));
    return roots() + chips('arp', ['', 'm', '7', 'maj7', 'm7', 'dim', 'm7b5', 'dim7', 'aug', 'sus2', 'sus4'].map(k => [k, CHORDS[k][0]]), 'Tipo')
      + chips('arpS', [[6, 'En 6ª cuerda'], [5, 'En 5ª cuerda']], 'Raíz en') + player();
  }],
  tecnica: ['Técnica', () => {
    const t = TECH.find(x => x.id === S.tech) || TECH[0];
    if (S.ex >= t.ex.length) S.ex = 0;
    V = { seq: t.ex[S.ex][1] };
    V.dots = seqDots(V.seq);
    say(t.name, t.tip);
    return chips('tech', TECH.map(x => [x.id, x.name])) + (t.ex.length > 1 ? chips('ex', t.ex.map((e, i) => [i, e[0]]), 'Ejercicio') : '') + player();
  }],
  teoria: ['Teoría', () => chips('theory', [['intervalos', 'Intervalos'], ['construir', 'Construir acordes'], ['circulo', 'Círculo de quintas'], ['ritmo', 'Ritmo']]) + THEORY[S.theory]()],
};
const THEORY = {
  intervalos() {
    const [d, name] = INTERVALS[S.iv], degs = S.iv && S.iv < 12 ? ['1', d] : ['1'];
    V = { spell: spelling(S.root, degs) };
    V.dots = mapDots(V.spell);
    V.pair = [48 + S.root - (S.root > 7 ? 12 : 0), S.iv];
    say(name, S.iv === 1 ? '1 traste' : `${S.iv} trastes`);
    return roots() + chips('iv', INTERVALS.map(([, l], i) => [i, `${l}<small>${i}</small>`]), 'Distancia') + '<div class="player"><button class="go" data-do="pair">Escuchar</button></div>';
  },
  construir() {
    const degs = degsOf(S.build), match = Object.entries(CHORDS).find(([, v]) => v[1] === S.build);
    V = { spell: spelling(S.root, degs) };
    V.dots = mapDots(V.spell);
    say(match ? chordName(S.root, match[0]) : 'Sin nombre común', degs.map(d => nm(noteAt(V.spell[S.root].note, d))).join('  '));
    return roots() + `<div class="row"><span>Apila</span>${['2', 'b3', '3', '4', 'b5', '5', '#5', 'bb7', 'b7', '7'].map(d => `<button class="chip" data-do="stack" data-v="${d}" aria-pressed="${degs.includes(d)}">${degText(d)}</button>`).join('')}</div>`
      + `<div class="row"><span>O prueba</span>${Object.entries(CHORDS).map(([, v]) => chip('build', v[1], v[0])).join('')}</div><div class="player"><button class="go" data-do="stackPlay">Escuchar</button></div>`;
  },
  circulo() {
    const spell = spelling(S.key, degsOf(SCALES.mayor[1])), acc = Object.values(spell).reduce((t, x) => t + x.note.a, 0);
    V = { spell, dots: mapDots(spell) };
    say(`${nm(spell[S.key].note)} mayor`, `${acc ? `${Math.abs(acc)} ${acc > 0 ? 'sostenido' : 'bemol'}${Math.abs(acc) > 1 ? 'es' : ''}`.replace('sostenidoes', 'sostenidos') : 'Sin alteraciones'} · relativa ${nm(spell[(S.key + 9) % 12].note)} menor`);
    const at = FIFTHS.indexOf(S.key);
    const ring = FIFTHS.map((pc, i) => {
      const a = (i * 30 - 90) * Math.PI / 180, near = [1, 11].includes(mod(i - at, 12));
      return `<g role="button" tabindex="0" data-set="key" data-v="${pc}" aria-pressed="${i === at}" aria-label="${pcName(pc)} mayor" class="${i === at ? 'on' : near ? 'near' : ''}"><circle cx="${170 + 134 * Math.cos(a)}" cy="${170 + 134 * Math.sin(a)}" r="31"/><text x="${170 + 134 * Math.cos(a)}" y="${175 + 134 * Math.sin(a)}">${pcName(pc)}</text></g>`;
    }).join('');
    return `<div class="two"><svg class="fifths" viewBox="0 0 340 340" role="group" aria-label="Círculo de quintas">${ring}<text x="170" y="166">Cada paso</text><text x="170" y="186">sube una 5ª</text></svg><div><h2>Los siete acordes de la tonalidad</h2>
    <div class="row">${keyChords(S.key).map((c, i) => `<button class="chip" data-do="degree" data-v="${i}">${nm(noteAt(spell[S.key].note, String(i + 1))) + ({ dim: '°' }[c.type] ?? c.type)}<small>${c.rn}</small></button>`).join('')}</div>
    <h2>Progresiones</h2><div class="row">${[['I V vi IV', '0,4,5,3'], ['ii V I', '1,4,0,0'], ['I IV V', '0,3,4,4'], ['vi IV I V', '5,3,0,4']].map(([l, v]) => `<button class="chip" data-do="prog" data-v="${v}">${l}</button>`).join('')}<button class="chip" data-do="stop">Detener</button></div><div class="player">${tempo()}</div></div></div>`;
  },
  ritmo() {
    const [name, d, count] = RHYTHM[S.fig];
    V = { seq: rhythmSeq(d) };
    V.dots = seqDots(V.seq);
    say(name, `Cuenta: ${count}`);
    return chips('fig', RHYTHM.map(([n, x], i) => [i, `${n}<small>${Math.round(4 / x)} por compás</small>`])) + player();
  },
};

function render() {
  stop(); G = null;
  const a = document.activeElement?.dataset || {}, sel = a.set ? `[data-set="${a.set}"][data-v="${a.v}"]` : a.do && a.v ? `[data-do="${a.do}"][data-v="${a.v}"]` : '';
  if (!TABS[S.tab]) S.tab = 'ruta';
  tone = S.guitar;
  if (+neck.dataset.frets !== fretCount()) buildNeck();
  document.body.classList.toggle('electric', S.guitar === 'electrica');
  $('mini').innerHTML = staff(120, 72); drawHand(); drawPick();
  $('nav').innerHTML = Object.entries(TABS).map(([k, [l]]) => `<button data-set="tab" data-v="${k}" aria-pressed="${S.tab === k}">${l}</button>`).join('');
  const seg = (k, l) => `<div role="group">${l.map(([v, t]) => `<button data-set="${k}" data-v="${v}" aria-pressed="${S[k] === v}">${t}</button>`).join('')}</div>`;
  $('guitar').innerHTML = seg('guitar', [['acustica', 'Acústica'], ['electrica', 'Eléctrica']]);
  $('opts').innerHTML = seg('label', [['note', 'Notas'], ['deg', 'Grados'], ['fin', 'Dedos']]) + seg('names', [['do', 'Do Re Mi'], ['c', 'C D E']]);
  const html = TABS[S.tab][1]();
  $('panel').innerHTML = `<div id="mission">${missionBar()}</div>${html}`;
  $('mission').hidden = !M;
  paint(); syncPlayer();
  document.body.classList.toggle('playing', S.tab === 'tocar');
  if (S.tab === 'tocar') drawTrack(V.seq, V.seq.reduce((a, n) => [...a, { time: a.length ? a.at(-1).time + V.seq[a.length - 1].d * 60 / S.bpm : 0 }], []), [], 0, 60 / S.bpm);
  if (S.tab === 'notas' && GAMES[S.notes]) newGame();
  else if (V.seq && S.notes !== 'explorar' || ['escalas', 'arpegios', 'acordes', 'tecnica'].includes(S.tab)) reveal((V.seq || []).map(key));
  if (sel) document.querySelector(sel)?.focus({ preventScroll: true });
  save('mastil.ajustes', S);
}

/* ---------- acciones ---------- */
const DO = {
  mission: v => startMission(+v),
  game: () => { if (P.live) { endGame(false); render(); } else startGame(); },
  withGuitar() {
    const seq = V.seq, name = $('big').textContent;
    custom = ['custom', S.tab === 'tecnica' || S.tab === 'escalas' || S.tab === 'arpegios' || S.tab === 'acordes' ? name : 'Tu ejercicio', () => seq];
    Object.assign(S, { tab: 'tocar', song: 'custom' }); M = null; P.result = null; render();
  },
  strum: () => strumChord(V.chord),
  hear: () => (S.notes === 'oido' ? hearInterval() : pluck(G.q)),
  answer(v, b) {
    if (G.lock) return;
    const ear = S.notes === 'oido', right = ear ? G.iv : midiOf(G.q.s, G.q.f) % 12, ok = +v === right;
    b.classList.add(ok ? 'yes' : 'no');
    const me = b; setTimeout(() => me.classList.remove('yes', 'no'), ok ? 900 : 2200);
    if (ear) { V.dots[key(G.b)] = { cls: 'target' }; paint(); hearInterval(); } else pluck(G.q);
    answer(ok, ear ? null : G.q, ear ? INTERVALS[right][1] : `Es ${both(right)}`);
  },
  pair() { audio(); const [a, i] = V.pair, t = ctx.currentTime; [[a, 5, 0], [a + i, 4, .6], [a, 5, 1.3], [a + i, 4, 1.3]].forEach(([m, s, d]) => pluck({ s, f: m - OPEN[s] }, t + d)); },
  stack(v) {
    const d = degsOf(S.build), order = x => parseDeg(x).semi;
    S.build = (d.includes(v) ? d.filter(x => x !== v) : [...d, v]).sort((a, b) => order(a) - order(b)).join(' ');
    render();
  },
  stackPlay() { strum(degsOf(S.build).map((d, i) => { const s = 6 - i % 6; return { s, f: 40 + mod(S.root - 4, 12) + 12 + parseDeg(d).semi - OPEN[s] }; })); },
  degree(v) { const c = keyChords(S.key)[v]; stop(); showChord(c.pc, c.type); strum(V.chord); say(chordName(c.pc, c.type), `Grado ${c.rn}`); reveal(V.chord.map(key)); },
  prog: v => progression(v.split(',').map(Number)),
  stop: () => render(),
};
function activate(b) {
  if (b.dataset.step) { if (playing) stop(); const i = +b.dataset.step; mark(i); pluck(V.seq[i]); return; }
  if (b.dataset.play) { if (playing === b.dataset.play) { stop(); paint(); } else ({ listen, turn })[b.dataset.play](); return; }
  if (b.dataset.do) return DO[b.dataset.do](b.dataset.v, b);
  const { set, v } = b.dataset;
  const type = typeof S[set];
  S[set] = type === 'number' ? +v : type === 'boolean' ? v === 'true' : v;
  if (set === 'label' && (playing || G)) { // cambiar la etiqueta no interrumpe lo que suena
    document.querySelectorAll('[data-set="label"]').forEach(x => x.setAttribute('aria-pressed', x.dataset.v === v));
    save('mastil.ajustes', S); paint();
    if (playing === 'turn') mark(turnAt);
    return;
  }
  if (!['label', 'names', 'guitar'].includes(set)) M = null;
  if (['song', 'tab', 'mode'].includes(set)) P.result = null;
  if (set === 'tech') S.ex = 0;
  render();
  if (set === 'guitar') strum(voicings(4, 'm')[0].notes); // muestra el sonido
  if (['note', 'str'].includes(set) && S.notes === 'explorar') pluck(V.seq[0]);
}
/* ---------- tocar, rasguear y estirar cuerdas ---------- */
const free = () => !G && !P.live && playing !== 'turn';
function tapCell(s, f) {
  if (playing) { stop(); paint(); }
  const held = V.chord?.find(n => n.s === s); // con un acorde puesto, la mano izquierda no se mueve
  if (V.chord && !held) return null; // cuerda que no se toca en ese acorde
  const n = held || { s, f, fin: V.dots?.[`${s}-${f}`]?.cls !== 'ghost' ? V.dots?.[`${s}-${f}`]?.fin : undefined };
  const voice = pluck({ s: n.s, f: n.f });
  readout(n);
  paint();
  for (const k in cells) { // el mismo sonido, en otros lugares
    const [s2, f2] = k.split('-').map(Number);
    if (!held && midiOf(s2, f2) === midiOf(n.s, n.f)) setCell(k, { ...V.dots?.[k], cls: `${V.dots?.[k]?.cls || ''} same` });
  }
  wobble(s);
  return { voice, n };
}
function wobble(s) {
  const row = Object.keys(cells).filter(k => k.startsWith(`${s}-`)).map(k => cells[k]);
  row.forEach(c => c.classList.remove('wobble'));
  cells[`${s}-0`].getBoundingClientRect(); // reinicia la animación
  row.forEach(c => c.classList.add('wobble'));
}
const rowH = 42, MAX_BEND = 4; // semitonos: dos tonos
let drag = null;
function fretAt(x) {
  let f = 0;
  while (f < fretCount() && x > cells[`1-${f}`].getBoundingClientRect().right) f++;
  return f;
}
neck.addEventListener('pointerdown', e => {
  const c = e.target.closest('.cell');
  if (!c || e.button || !free()) return;
  endDrag();
  audio();
  const s = +c.dataset.s, f = +c.dataset.f, hit = tapCell(s, f);
  drag = { id: e.pointerId, y0: e.clientY, y: e.clientY, x0: e.clientX, skip: s, mode: 'wait', hit, timer: 0 };
  // si se queda quieto un instante, la nota queda agarrada y se puede estirar
  if (hit?.n.f) drag.timer = setTimeout(() => {
    if (drag?.mode !== 'wait') return;
    drag.mode = 'bend';
    cells[`${hit.n.s}-${hit.n.f}`].classList.add('held');
  }, 220);
});
addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  if (!free() || !(e.buttons & 1)) return endDrag();
  if (drag.mode === 'wait' && Math.abs(e.clientY - drag.y0) > 7) { drag.mode = 'strum'; clearTimeout(drag.timer); }
  if (drag.mode === 'strum') {
    const top = neck.getBoundingClientRect().top;
    const a = drag.y - top, z = e.clientY - top, down = z > a;
    for (let i = 0; i < 6; i++) { // todas las cuerdas cruzadas, aunque el movimiento sea rápido
      const s = down ? i + 1 : 6 - i, mid = (s - .5) * rowH;
      if (!(down ? a < mid && z >= mid : a > mid && z <= mid)) continue;
      if (drag.skip === s) { drag.skip = 0; continue; }
      drag.skip = 0;
      tapCell(s, fretAt(e.clientX));
    }
    drag.y = e.clientY;
  }
  if (drag.mode === 'bend') bend(e.clientY - drag.y0, e.clientY);
});
function bend(dy) {
  const { n, voice } = drag.hit;
  const semis = Math.min(MAX_BEND, Math.max(0, Math.abs(dy) - 4) / 26);
  bendTo(voice, semis);
  const push = Math.sign(dy) * Math.min(Math.abs(dy), 108), cell = cells[`${n.s}-${n.f}`];
  const x = cell.offsetLeft + cell.offsetWidth / 2, y = (n.s - .5) * rowH;
  let line = $('bent');
  if (!line) {
    neck.insertAdjacentHTML('beforeend', '<svg id="bent" aria-hidden="true"><path/></svg>');
    line = $('bent');
    Object.keys(cells).filter(k => k.startsWith(`${n.s}-`)).forEach(k => cells[k].classList.add('nostring'));
  }
  line.firstChild.setAttribute('d', `M0 ${y}L${x} ${y + push}L${neck.scrollWidth} ${y}`);
  cell.firstChild.style.transform = `translateY(${push}px)`;
  const tones = Math.round(semis * 2) / 4;
  $('small').textContent = tones ? `Bending +${String(tones).replace('.', ',')} ${tones > 1 ? 'tonos' : 'tono'}${semis === MAX_BEND ? ' · tope' : ''}` : 'Agarrada: muévela arriba o abajo';
}
function endDrag() {
  if (!drag) return;
  clearTimeout(drag.timer);
  if (drag.mode === 'bend') {
    bendTo(drag.hit.voice, 0); // la cuerda regresa a su nota
    $('bent')?.remove();
    for (const k in cells) { cells[k].classList.remove('held', 'nostring'); cells[k].firstChild.style.transform = ''; }
  }
  drag = null;
}
addEventListener('pointerup', endDrag);
addEventListener('pointercancel', endDrag);
document.addEventListener('click', e => {
  if (e.target.closest('#pick') && lastStroke[1]) return handSide($('pick'), ...lastStroke, true); // repetir en lento
  const c = e.target.closest('.cell');
  if (c) {
    const s = +c.dataset.s, f = +c.dataset.f;
    if (P.live) return; // el sonido de la pantalla confundiría al micrófono
    if (playing === 'turn') return turnHit(s, f);
    if (G) return gameHit(s, f);
    if (!e.detail) tapCell(s, f); // teclado; con mouse o dedo ya sonó al presionar
    return;
  }
  const b = e.target.closest('[data-set],[data-do],[data-play],[data-step]');
  if (b) activate(b);
});
document.addEventListener('keydown', e => {
  const c = e.target.closest?.('.cell'), g = e.target.closest?.('g[data-set]');
  if (g && ['Enter', ' '].includes(e.key)) { e.preventDefault(); activate(g); }
  const mv = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
  const to = c && mv && cells[`${+c.dataset.s + mv[0]}-${+c.dataset.f + mv[1]}`];
  if (to) { e.preventDefault(); c.tabIndex = -1; to.tabIndex = 0; to.focus(); }
});
document.addEventListener('input', e => {
  if (e.target.id === 'bpm') { S.bpm = +e.target.value; $('bpmv').textContent = S.bpm; }
  if (e.target.id === 'click') S.click = e.target.checked;
  save('mastil.ajustes', S);
});
render();
}
