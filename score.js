// Pentagrama + tablatura en SVG. La guitarra se escribe una octava arriba de como suena.
const H = 5;
const stepOf = (midi, n) => 7 * (Math.floor((midi + 12 - n.a) / 12) - 1) + n.l;
const accText = a => (a > 0 ? '♯'.repeat(a) : '♭'.repeat(-a));
const line = (x1, y1, x2, y2, c = '') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${c}"/>`;

function staff(w, base) { // base = y de la línea inferior (Mi, paso 30)
  return [0, 1, 2, 3, 4].map(i => line(0, base - i * 2 * H, w, base - i * 2 * H, 'st')).join('')
    + `<text x="4" y="${base}" class="clef">𝄞</text>`;
}
function head(x, step, base, { acc = '', hollow = false } = {}) {
  let o = '';
  for (let s = 28; s >= step; s -= 2) o += line(x - 11, base - (s - 30) * H, x + 11, base - (s - 30) * H, 'st');
  for (let s = 40; s <= step; s += 2) o += line(x - 11, base - (s - 30) * H, x + 11, base - (s - 30) * H, 'st');
  const y = base - (step - 30) * H;
  return o + `<ellipse cx="${x}" cy="${y}" rx="6.4" ry="4.6" transform="rotate(-20 ${x} ${y})" class="${hollow ? 'hollow' : 'nh'}"/>`
    + (acc ? `<text x="${x - 10}" y="${y + 6}" text-anchor="end" class="acc">${acc}</text>` : '');
}
function miniStaff(midi, n) {
  let step = stepOf(midi, n);
  const high = step > 45; // no cabe: se escribe una octava abajo y se marca 8va
  if (high) step -= 7;
  const base = step < 28 ? 56 : step > 40 ? 88 : 72;
  return staff(120, base) + head(82, step, base, { acc: accText(n.a) }) + (high ? '<text x="100" y="14">8va</text>' : '');
}

function score(seq, noteOf) {
  const x = i => 62 + i * 42, w = x(seq.length) - 6;
  const steps = seq.map(n => stepOf(soundOf(n), noteOf(n)));
  const base = 40 + 8 * H + Math.max(0, Math.max(...steps) - 38) * H;
  const tab = base + Math.max(0, 30 - Math.min(...steps)) * H + 58, L = 13;
  const y = s => base - (s - 30) * H, last = {};
  let o = staff(w, base), hit = '', beat = 0, groups = [];

  seq.forEach((n, i) => {
    const s = steps[i], a = noteOf(n).a;
    const acc = a !== (last[s] ?? 0) ? accText(a) || '♮' : '';
    last[s] = a;
    o += head(x(i), s, base, { acc, hollow: n.d >= 2 });
    const b = Math.floor(beat + 1e-6);
    if (n.d < 1 && groups.at(-1)?.b === b && groups.at(-1).d === n.d) groups.at(-1).i.push(i);
    else groups.push({ b, d: n.d, i: [i] });
    beat += n.d;
  });
  for (const g of groups) { // plicas y barras
    if (g.d >= 4) continue;
    const mean = g.i.reduce((t, i) => t + steps[i], 0) / g.i.length, up = mean < 34, dir = up ? -1 : 1;
    const ys = g.i.map(i => y(steps[i])), end = (up ? Math.min(...ys) : Math.max(...ys)) + dir * 30;
    const sx = i => x(i) + (up ? 6 : -6);
    g.i.forEach((i, k) => { o += line(sx(i), ys[k], sx(i), end, 'stem'); });
    const bars = g.d >= 1 ? 0 : g.d === .25 ? 2 : 1, a = sx(g.i[0]);
    const z = g.i.length > 1 ? sx(g.i.at(-1)) : a + 9;
    for (let k = 0; k < bars; k++) o += line(a, end - dir * k * 7, z, end - dir * k * 7, 'beam');
    if (Math.abs(g.d - 1 / 3) < 1e-6) o += `<text x="${(a + z) / 2}" y="${end + (up ? -6 : 16)}" text-anchor="middle" class="sm">3</text>`;
  }

  for (let s = 1; s <= 6; s++) o += line(0, tab + (s - 1) * L, w, tab + (s - 1) * L, 'st');
  o += ['T', 'A', 'B'].map((c, i) => `<text x="12" y="${tab + 19 + i * 19}" class="tabk">${c}</text>`).join('');
  const FX = { h: 'H', p: 'P', b: '↗ 1', s: '⟋', v: '∿', t: 'T', m: 'PM', o: '◇' }, foot = tab + 5 * L + 24;
  seq.forEach((n, i) => {
    const ty = tab + (n.s - 1) * L;
    o += `<rect x="${x(i) - 9}" y="${ty - 7}" width="18" height="14" class="bgd"/><text x="${x(i)}" y="${ty + 5}" text-anchor="middle" class="fr">${n.f}</text>`;
    if (n.fx) o += `<text x="${x(i)}" y="${tab - 12}" text-anchor="middle" class="sm">${FX[n.fx]}</text>`;
    if (n.pick) o += `<text x="${x(i)}" y="${foot}" text-anchor="middle" class="sm">${{ d: '↓', u: '↑' }[n.pick] || n.pick}</text>`;
    hit += `<rect x="${x(i) - 21}" y="0" width="42" height="${foot + 8}" class="hit" data-step="${i}"/>`;
  });
  return `<svg width="${w}" height="${foot + 10}" role="img" aria-label="Partitura y tablatura del ejercicio"><rect id="cur" x="-60" y="0" width="38" height="${foot + 8}" rx="8"/>${o}${hit}</svg>`;
}
const scoreX = i => 62 + i * 42;
