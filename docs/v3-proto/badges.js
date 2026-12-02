// Emoji-like badge icons (viewBox 0 0 24 24): chunky ink outline, gradient fill, white gloss
const BADGE = {
  star:   { d: 'm12 1.8 3.1 6.3 6.9.9-5 4.8 1.3 6.9L12 17.4l-6.3 3.3L7 13.8 2 9l6.9-.9z', f: ['#FFE27A', '#FFC93C', '#E09A12'] },
  shield: { d: 'M12 1.8 20.6 5v6.4c0 5.2-3.6 9.1-8.6 10.8-5-1.7-8.6-5.6-8.6-10.8V5z', f: ['#9FE7FF', '#3FA7F5', '#1E5FD0'] },
  drop:   { d: 'M12 1.6c3.4 4.6 7.4 9 7.4 13.2A7.4 7.4 0 0 1 4.6 14.8C4.6 10.6 8.6 6.2 12 1.6z', f: ['#FF9BB0', '#FF4D6D', '#C4173C'] },
  bolt:   { d: 'M13.6 1.5 4.5 13.6h6.2l-1.6 8.9 9.4-12.6h-6.3z', f: ['#F6C7FF', '#D946EF', '#9D1BC2'] },
  crown:  { d: 'M2.5 7.5 7.5 11.5 12 4.2l4.5 7.3 5-4-2 12.5H4.5z', f: ['#FFE27A', '#FFC93C', '#E09A12'] }
};
function badgeSvg(kind, n) {
  const b = BADGE[kind], id = 'bg-' + kind;
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${b.f[0]}"/><stop offset=".5" stop-color="${b.f[1]}"/><stop offset="1" stop-color="${b.f[2]}"/></linearGradient></defs>`
    + `<path d="${b.d}" fill="url(#${id})" stroke="#150630" stroke-width="2.6" stroke-linejoin="round" paint-order="stroke"/>`
    + `<ellipse cx="9.5" cy="8" rx="2.6" ry="1.6" fill="#fff" opacity=".7" transform="rotate(-30 9.5 8)"/>`
    + (n > 1 ? `<text x="12" y="${kind === 'drop' ? 17.6 : 15.8}" text-anchor="middle" font-family="Rubik,Arial Black,sans-serif" font-weight="900" font-size="10.5" fill="#fff" stroke="#150630" stroke-width="2.4" paint-order="stroke">${n}</text>` : '')
    + '</svg>';
}
module.exports = { BADGE, badgeSvg };
