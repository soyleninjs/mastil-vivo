// Mano izquierda a color y púa en 3D
const FINGERS = {
  1: ['índice', '#4cc4ff'], 2: ['medio', '#ffd23f'], 3: ['anular', '#7be07b'], 4: ['meñique', '#c79bff'], 5: ['mano derecha', '#ffffff'],
};

// Palma izquierda vista de frente: pulgar a la izquierda
const HAND = { // x, y de la base, largo, giro
  1: [66, 100, 62, -7], 2: [90, 96, 72, -1], 3: [113, 99, 66, 5], 4: [134, 108, 50, 13],
};
function handSVG(fin) {
  const skin = '#e9b996', edge = '#8a5a41';
  const finger = ([x, y, len, rot], k) => {
    const on = fin === k, c = FINGERS[k][1], w = k === 4 ? 19 : 22;
    return `<g transform="rotate(${rot} ${x} ${y})" class="finger${on ? ' on' : ''}" style="--fc:${c}">
      <rect x="${x - w / 2}" y="${y - len}" width="${w}" height="${len + 14}" rx="${w / 2}" fill="${on ? c : skin}" stroke="${on ? '#fff' : edge}" stroke-width="${on ? 3 : 1.5}"/>
      <path d="M${x - w / 2 + 4} ${y - len * .34}h${w - 8}M${x - w / 2 + 4} ${y - len * .66}h${w - 8}" stroke="${edge}" stroke-width="1.5" fill="none" opacity=".55"/>
      <circle cx="${x}" cy="${y - len + 12}" r="10" fill="${c}" stroke="#21130f" stroke-width="1.5"/>
      <text x="${x}" y="${y - len + 17}" text-anchor="middle" style="fill:#21130f;font-weight:700">${k}</text></g>`;
  };
  return `<path d="M58 96 Q52 130 66 152 L68 172 H126 L128 150 Q146 132 144 102 Q120 88 100 90 Q76 88 58 96Z" fill="${skin}" stroke="${edge}" stroke-width="1.5"/>
    <path d="M62 148 Q34 138 22 112 Q14 96 26 90 Q38 86 44 102 Q52 116 64 118Z" fill="${skin}" stroke="${edge}" stroke-width="1.5"/>
    <path d="M66 122 Q92 108 132 118M70 138 Q96 130 120 140" stroke="${edge}" stroke-width="1.5" fill="none" opacity=".4"/>
    ${Object.entries(HAND).map(([k, v]) => finger(v, +k)).join('')}`;
}

// Púa en corte y en perspectiva: las cuerdas van hacia el fondo, la púa baja o sube y se voltea
const rowY = s => 34 + (6 - s) * 24; // 6ª arriba
const DEPTH = { x: 74, y: -26 };
function pickScene(s, stroke) {
  const strings = [6, 5, 4, 3, 2, 1].map(n => {
    const y = rowY(n), on = n === s, w = 2.5 + n * .9, c = on ? '#8ff0d2' : '#c9bdb0';
    return `<line x1="128" y1="${y}" x2="${128 + DEPTH.x}" y2="${y + DEPTH.y}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>
      <circle cx="128" cy="${y}" r="${w / 2 + 2}" fill="${c}" stroke="#21130f"/>
      <text x="${134 + DEPTH.x}" y="${y + DEPTH.y + 5}" style="font-size:13px;fill:${on ? '#8ff0d2' : '#bfa9a0'};font-weight:${on ? 700 : 400}">${n}</text>`;
  }).join('');
  return strings;
}
// lámina 3D: cara trasera, cantos y cara delantera
const PLECTRUM = (() => {
  const front = 'M-46 -20 Q-20 -24 4 -8 Q12 0 4 8 Q-20 24 -46 20 Q-56 0 -46 -20Z', off = 9;
  const edges = Array.from({ length: off }, (_, i) => `<path d="${front}" transform="translate(${off - i} ${-(off - i) * .4})" fill="#b86a12"/>`).join('');
  return `${edges}<path d="${front}" fill="#ffb52e" stroke="#fff3d6" stroke-width="1.5"/><path d="M-42 -13 Q-22 -16 -6 -5" stroke="#fff" stroke-width="3" fill="none" opacity=".7" stroke-linecap="round"/>`;
})();
const TILT = 30; // la punta se queda atrás del movimiento
function pickFrames(s, stroke) {
  const y = rowY(s), dir = stroke === 'd' ? 1 : -1;
  const at = (dy, rot) => ({ transform: `translate(116px, ${y + dy * dir}px) rotate(${rot * dir}deg)` });
  return [at(-28, -8), { ...at(-9, -TILT), offset: .35 }, { ...at(9, -TILT), offset: .6 }, at(24, -6)];
}
function handSide(svg, s, stroke, slow) {
  const word = { d: ['ABAJO', '↓'], u: ['ARRIBA', '↑'] }[stroke];
  const finger = { P: 'PULGAR', I: 'ÍNDICE', M: 'MEDIO', A: 'ANULAR' }[stroke];
  svg.innerHTML = pickScene(s) + (word
    ? `<text x="236" y="112" style="font-size:54px;font-weight:700;fill:#ffb52e">${word[1]}</text><text x="232" y="136" style="font-size:17px;font-weight:700;fill:#fff">${word[0]}</text>
       <path d="M58 ${stroke === 'd' ? rowY(s) - 30 : rowY(s) + 30}V${stroke === 'd' ? rowY(s) + 22 : rowY(s) - 22}" stroke="#fff" stroke-width="3" stroke-dasharray="5 5"/>
       <path d="M50 ${stroke === 'd' ? rowY(s) + 16 : rowY(s) - 16}l8 ${stroke === 'd' ? 13 : -13} 8 ${stroke === 'd' ? -13 : 13}z" fill="#fff"/>
       <g id="plec">${PLECTRUM}</g>`
    : finger ? `<circle cx="102" cy="${rowY(s)}" r="15" fill="#8ff0d2"/><text x="102" y="${rowY(s) + 6}" text-anchor="middle" style="font-size:17px;font-weight:700;fill:#0d3329">${stroke}</text><text x="232" y="120" style="font-size:17px;font-weight:700;fill:#fff">${finger}</text>`
      : '<text x="20" y="95" style="fill:#bfa9a0">púa</text>');
  const p = svg.querySelector('#plec');
  if (!p) return;
  const frames = pickFrames(s, stroke);
  p.style.transform = frames[2].transform;
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  if (!still) p.animate(frames, { duration: slow ? 1100 : 320, easing: 'ease-in-out' });
}
