/**
 * Dev utility: render every scenario diagram to a single SVG contact sheet so the
 * drawings can be reviewed side by side without a browser.
 *
 *   npx esbuild web/src/contact-sheet.ts --bundle --platform=node --outfile=/tmp/sheet.cjs
 *   node /tmp/sheet.cjs > /tmp/sheet.svg
 */
import { SCENARIOS } from './scenarios';
import { VIEWBOX } from './diagram';

const COLS = 4;
const PAD = 12;
const LABEL = 26;
const CW = VIEWBOX.w + PAD * 2;
const CH = VIEWBOX.h + PAD + LABEL;
const rows = Math.ceil(SCENARIOS.length / COLS);

const cells = SCENARIOS.map((s, i) => {
  const x = (i % COLS) * CW;
  const y = Math.floor(i / COLS) * CH;
  // Strip the outer <svg> wrapper and re-nest the body at this cell's origin.
  const body = s.draw().replace(/^[\s\S]*?>/, '').replace(/<\/svg>\s*$/, '');
  return `<g transform="translate(${x + PAD} ${y + PAD})">
    <svg width="${VIEWBOX.w}" height="${VIEWBOX.h}" viewBox="0 0 ${VIEWBOX.w} ${VIEWBOX.h}">${body}</svg>
    <text x="${VIEWBOX.w / 2}" y="${VIEWBOX.h + 17}" text-anchor="middle"
      font-family="sans-serif" font-size="11" fill="#0b1220">${s.title.replace(/&/g, '&amp;')}</text>
  </g>`;
});

process.stdout.write(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${COLS * CW}" height="${rows * CH}"
    viewBox="0 0 ${COLS * CW} ${rows * CH}">
    <rect width="100%" height="100%" fill="#ffffff"/>
    ${cells.join('\n')}
  </svg>\n`,
);
