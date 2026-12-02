// Staunton-style chunky glyphs, viewBox 0 0 100 100, facing left (mirror for the top side if wanted)
const BASE = 'M18 93 Q18 84 27 84 H73 Q82 84 82 93 Z M28 84 Q28 77 34 77 H66 Q72 77 72 84 Z';
const G = {
  P: BASE + ' M37 77 C37 62 44 57 45 50 H41 Q37 50 37 46 Q37 42 42 42 H58 Q63 42 63 46 Q63 50 59 50 H55 C56 57 63 62 63 77 Z M50 15 A13 13 0 1 1 49.9 15 Z',
  R: BASE + ' M33 77 L36 44 H64 L67 77 Z M29 44 Q29 39 34 39 H66 Q71 39 71 44 Z M28 39 V17 H38 V25 H45 V17 H55 V25 H62 V17 H72 V39 Z',
  N: BASE + ' M30 77 C31 66 40 60 47 53 C41 56 33 58 27 55 C21 51 22 45 28 40 L42 27 C44 21 48 16 53 14 L55 6 L60 14 C73 17 81 32 79 50 C78 63 72 70 71 77 Z',
  B: BASE + ' M36 77 C38 66 44 62 44 58 H40 Q36 58 36 54 Q36 50 40 50 H60 Q64 50 64 54 Q64 58 60 58 H56 C56 62 62 66 64 77 Z M50 16 C62 24 66 34 64 42 Q62 50 50 50 Q38 50 36 42 C34 34 38 24 50 16 Z M50 5 A6 6 0 1 1 49.9 5 Z',
  Q: BASE + ' M32 77 C34 64 40 58 40 54 H60 C60 58 66 64 68 77 Z M34 54 L24 24 L38 38 L42 16 L50 34 L58 16 L62 38 L76 24 L66 54 Z M24 13 A5 5 0 1 1 23.9 13 Z M42 7 A5 5 0 1 1 41.9 7 Z M58 7 A5 5 0 1 1 57.9 7 Z M76 13 A5 5 0 1 1 75.9 13 Z M50 18 A5 5 0 1 1 49.9 18 Z',
  K: BASE + ' M33 77 C35 64 39 58 39 54 H61 C61 58 65 64 67 77 Z M32 54 C26 46 26 34 36 30 C42 28 47 31 50 36 C53 31 58 28 64 30 C74 34 74 46 68 54 Z M46 30 V22 H40 V15 H46 V8 H54 V15 H60 V22 H54 V30 Z'
};
// detail strokes (ink, drawn over the fill)
const D = {
  N: '<circle cx="54" cy="27" r="3.4" fill="var(--ink)"/><path d="M62 18 C70 28 72 40 70 52" fill="none" stroke="var(--hi)" stroke-width="4" stroke-linecap="round" opacity=".8"/>',
  B: '<path d="M54 26 L46 38" stroke="var(--ink)" stroke-width="4.5" stroke-linecap="round"/>',
  R: '', P: '', Q: '<path d="M38 50 H62" stroke="var(--ink)" stroke-width="3.5" stroke-linecap="round" opacity=".55"/>', K: '<path d="M38 50 H62" stroke="var(--ink)" stroke-width="3.5" stroke-linecap="round" opacity=".55"/>'
};
function svg(cls, team) {
  const c = team === 'mr' ? { f1: '#FFD08A', f2: '#FF9F1C', f3: '#C26A00', hi: '#FFF1D6' } : { f1: '#C4B5FD', f2: '#7C3AED', f3: '#4C1D95', hi: '#EDE7FF' };
  const id = 'g' + cls + team;
  return `<svg viewBox="0 0 100 100" style="--ink:#150630;--hi:${c.hi}" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.f1}"/><stop offset=".55" stop-color="${c.f2}"/><stop offset="1" stop-color="${c.f3}"/></linearGradient></defs>
  <path d="${G[cls]}" fill="url(#${id})" stroke="#150630" stroke-width="5" stroke-linejoin="round" paint-order="stroke"/>${D[cls] || ''}</svg>`;
}
module.exports = { G, D, svg };
