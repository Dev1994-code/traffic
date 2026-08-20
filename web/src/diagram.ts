/**
 * SVG primitives for top-down collision diagrams.
 *
 * These are the interface. An officer taps a picture, not a form, and the two
 * drivers standing beside them can see the same picture and agree or object on
 * the spot — so the drawings have to be unambiguous at thumbnail size and carry
 * no text that would need translating.
 *
 * Convention throughout: BLUE is vehicle A, RED is vehicle B. A car drawn at
 * rotation 0 faces north (up). Rotation is clockwise degrees.
 */

export const BLUE = '#2563eb';
export const RED = '#dc2626';

const ROAD = '#9ca3af';
const ROAD_EDGE = '#6b7280';
const LANE_MARK = '#f8fafc';
const CENTRE_MARK = '#fbbf24';

export const VIEWBOX = { w: 240, h: 200 };

/** Direction a car faces, as clockwise degrees from north. */
export const EAST = 90;
export const WEST = 270;
export const NORTH = 0;
export const SOUTH = 180;

function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp(((n >> 16) & 255) * amount);
  const g = clamp(((n >> 8) & 255) * amount);
  const b = clamp((n & 255) * amount);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

export interface CarOpts {
  x: number;
  y: number;
  /** Clockwise degrees from north. */
  rot?: number;
  color?: string;
  /** Scale factor; 1 draws a 22x46 vehicle. */
  scale?: number;
  /** Draw a motion arrow ahead of the vehicle. */
  moving?: boolean;
  /** Draw the vehicle greyed out — a third-party car for context. */
  muted?: boolean;
}

export function car(o: CarOpts): string {
  const { x, y, rot = 0, color = BLUE, scale = 1, moving = false, muted = false } = o;
  const body = muted ? '#94a3b8' : color;
  const roof = shade(body, 0.78);
  const glass = muted ? '#cbd5e1' : '#dbeafe';

  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${scale})" ${muted ? 'opacity="0.55"' : ''}>
    ${moving ? motionArrow(body) : ''}
    <rect x="-11" y="-23" width="22" height="46" rx="6" fill="${body}"/>
    <path d="M -8.5 -15 L 8.5 -15 L 6.5 -8 L -6.5 -8 Z" fill="${glass}"/>
    <rect x="-9" y="-7" width="18" height="13" rx="2.5" fill="${roof}"/>
    <path d="M -6.5 7 L 6.5 7 L 8.5 14 L -8.5 14 Z" fill="${glass}"/>
    <rect x="-9.5" y="-24" width="5.5" height="2.6" rx="1.3" fill="#fde68a"/>
    <rect x="4" y="-24" width="5.5" height="2.6" rx="1.3" fill="#fde68a"/>
  </g>`;
}

function motionArrow(color: string): string {
  return `<g opacity="0.9">
    <line x1="0" y1="30" x2="0" y2="46" stroke="${color}" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M 0 26 L -5.5 35 L 5.5 35 Z" fill="${color}"/>
  </g>`;
}

/** Horizontal road band spanning the full width. */
export function hRoad(y: number, h: number): string {
  return `<g>
    <rect x="-10" y="${y}" width="${VIEWBOX.w + 20}" height="${h}" fill="${ROAD}"/>
    <line x1="-10" y1="${y}" x2="${VIEWBOX.w + 10}" y2="${y}" stroke="${ROAD_EDGE}" stroke-width="2"/>
    <line x1="-10" y1="${y + h}" x2="${VIEWBOX.w + 10}" y2="${y + h}" stroke="${ROAD_EDGE}" stroke-width="2"/>
  </g>`;
}

/** Vertical road band spanning the full height. */
export function vRoad(x: number, w: number): string {
  return `<g>
    <rect x="${x}" y="-10" width="${w}" height="${VIEWBOX.h + 20}" fill="${ROAD}"/>
    <line x1="${x}" y1="-10" x2="${x}" y2="${VIEWBOX.h + 10}" stroke="${ROAD_EDGE}" stroke-width="2"/>
    <line x1="${x + w}" y1="-10" x2="${x + w}" y2="${VIEWBOX.h + 10}" stroke="${ROAD_EDGE}" stroke-width="2"/>
  </g>`;
}

/** Dashed lane divider (white) or centre line (yellow) across the width. */
export function hDivider(y: number, kind: 'lane' | 'centre' = 'lane', solid = false): string {
  const stroke = kind === 'centre' ? CENTRE_MARK : LANE_MARK;
  return `<line x1="-10" y1="${y}" x2="${VIEWBOX.w + 10}" y2="${y}" stroke="${stroke}"
    stroke-width="2.5" ${solid ? '' : 'stroke-dasharray="12 10"'} stroke-linecap="round"/>`;
}

export function vDivider(x: number, kind: 'lane' | 'centre' = 'lane', solid = false): string {
  const stroke = kind === 'centre' ? CENTRE_MARK : LANE_MARK;
  return `<line x1="${x}" y1="-10" x2="${x}" y2="${VIEWBOX.h + 10}" stroke="${stroke}"
    stroke-width="2.5" ${solid ? '' : 'stroke-dasharray="12 10"'} stroke-linecap="round"/>`;
}

/** A four-way junction: horizontal band crossing a vertical band. */
export function junction(hy = 52, hh = 96, vx = 72, vw = 96): string {
  return `<g>
    ${hRoad(hy, hh)}
    ${vRoad(vx, vw)}
    <rect x="${vx}" y="${hy}" width="${vw}" height="${hh}" fill="${ROAD}"/>
    <line x1="${vx}" y1="${hy}" x2="${vx + vw}" y2="${hy}" stroke="${ROAD}" stroke-width="3"/>
    <line x1="${vx}" y1="${hy + hh}" x2="${vx + vw}" y2="${hy + hh}" stroke="${ROAD}" stroke-width="3"/>
    <line x1="${vx}" y1="${hy}" x2="${vx}" y2="${hy + hh}" stroke="${ROAD}" stroke-width="3"/>
    <line x1="${vx + vw}" y1="${hy}" x2="${vx + vw}" y2="${hy + hh}" stroke="${ROAD}" stroke-width="3"/>
  </g>`;
}

/** Octagonal stop sign. */
export function stopSign(x: number, y: number): string {
  const pts = Array.from({ length: 8 }, (_, i) => {
    const a = (Math.PI / 4) * i + Math.PI / 8;
    return `${(x + 13 * Math.cos(a)).toFixed(1)},${(y + 13 * Math.sin(a)).toFixed(1)}`;
  }).join(' ');
  return `<polygon points="${pts}" fill="#dc2626" stroke="#fff" stroke-width="2.5"/>`;
}

/** Traffic signal head, `lit` selecting which lamp glows. */
export function signal(x: number, y: number, lit: 'red' | 'green' | 'none' = 'red'): string {
  const lamp = (cy: number, on: boolean, colour: string) =>
    `<circle cx="${x}" cy="${cy}" r="3.4" fill="${on ? colour : '#374151'}"/>`;
  return `<g>
    <rect x="${x - 5.5}" y="${y - 13}" width="11" height="26" rx="3" fill="#1f2937"/>
    ${lamp(y - 7, lit === 'red', '#ef4444')}
    ${lamp(y, false, '#f59e0b')}
    ${lamp(y + 7, lit === 'green', '#22c55e')}
  </g>`;
}

/** Parking bays along a horizontal edge. */
export function parkingBays(x: number, y: number, count: number, w = 26, h = 34): string {
  return Array.from(
    { length: count },
    (_, i) =>
      `<rect x="${x + i * w}" y="${y}" width="${w}" height="${h}" fill="none"
        stroke="${LANE_MARK}" stroke-width="2.5"/>`,
  ).join('');
}

/** Curved path hint showing an intended turn. */
export function turnHint(d: string, color: string): string {
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="3"
    stroke-dasharray="7 6" stroke-linecap="round" opacity="0.75"/>`;
}

/** Impact burst drawn at the point of contact. */
export function impact(x: number, y: number): string {
  const pts = Array.from({ length: 12 }, (_, i) => {
    const a = (Math.PI / 6) * i;
    const r = i % 2 === 0 ? 12 : 5.5;
    return `${(x + r * Math.cos(a)).toFixed(1)},${(y + r * Math.sin(a)).toFixed(1)}`;
  }).join(' ');
  return `<polygon points="${pts}" fill="#fbbf24" stroke="#b45309" stroke-width="1.5"/>`;
}

/** Wrap composed elements in a scene with a grass/verge background. */
export function scene(...parts: string[]): string {
  return `<svg viewBox="0 0 ${VIEWBOX.w} ${VIEWBOX.h}" xmlns="http://www.w3.org/2000/svg"
    class="diagram" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    <rect width="${VIEWBOX.w}" height="${VIEWBOX.h}" fill="#e2e8f0"/>
    ${parts.join('\n')}
  </svg>`;
}
