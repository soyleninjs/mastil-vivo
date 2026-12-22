// Sección "Tocar": pista de notas, afinador, puntaje e historial (usa los globales de app.js vía `ui`)
const seqOf = (str, durs) => parseSeq(str, 1).map((n, i) => ({ ...n, d: durs?.[i] ?? 1 }));
const half = (len, at) => Array.from({ length: len }, (_, i) => (at.includes(i) ? 2 : 1));
const SONGS = [
  ['aire', 'Cuerdas al aire', () => seqOf('6:0.0 5:0.0 4:0.0 3:0.0 2:0.0 1:0.0 2:0.0 3:0.0 4:0.0 5:0.0 6:0.0')],
  ['alegria', 'Himno a la alegría', () => seqOf('1:0.0 1:0.0 1:1.1 1:3.3 1:3.3 1:1.1 1:0.0 2:3.3 2:1.1 2:1.1 2:3.3 1:0.0 1:0.0 2:3.3 2:3.3', half(15, [14]))],
  ['estrellita', 'Estrellita', () => seqOf('2:1.1 2:1.1 1:3.3 1:3.3 1:5.4 1:5.4 1:3.3 1:1.1 1:1.1 1:0.0 1:0.0 2:3.3 2:3.3 2:1.1', half(14, [6, 13]))],
  ['domayor', 'Escala de Do', () => seqOf('5:3.3 4:0.0 4:2.2 4:3.3 3:0.0 3:2.2 2:0.0 2:1.1 2:0.0 3:2.2 3:0.0 4:3.3 4:2.2 4:0.0 5:3.3')],
  ['penta', 'Pentatónica de La', () => upDown(scaleBox(9, 'pentam', 0)).map(n => ({ ...n, d: 1 }))],
  ['arana', 'La araña', () => [6, 5, 4, 3, 2, 1].flatMap(s => [5, 6, 7, 8].map((f, i) => ({ s, f, fin: i + 1, d: 1 })))],
];
