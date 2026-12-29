/**
 * The arena rim, seen from the floor: overlapping ribbed plates that ring the sky, low and far ahead, tall and
 * near at the edges. Generated here once at build time and coloured by the --plate-* tokens.
 */

const VW = 1600, VH = 620, AXIS = 610; // AXIS: the far point of the ring, left of centre so the right side towers

type Plate = { a: number; b: number; h: number; dir: 1 | -1; k: number };

function side(dir: 1 | -1, count: number, w0: number, wr: number, h0: number, hr: number): Plate[] {
  const out: Plate[] = [];
  let x = AXIS, w = w0, h = h0;
  for (let k = 0; k < count; k++) { out.push({ a: x, b: x + dir * w, h, dir, k }); x += dir * w; w *= wr; h *= hr; }
  return out;
}

const n = (v: number) => Math.round(v * 10) / 10;

function shape({ a, b, h, dir }: Plate, inset = 0, drop = 0) {
  const w = Math.abs(b - a), y = VH - h + drop, x = a + dir * inset, r = Math.min(w * 0.62, h * 0.55);
  const over = w * 0.5; // runs on under the next plate
  return `M${n(x)} ${VH} L${n(x + dir * w * 0.02)} ${n(y + r)} C${n(x + dir * w * 0.03)} ${n(y + r * 0.42)} ${n(x + dir * w * 0.2)} ${n(y + r * 0.08)} ${n(x + dir * w * 0.52)} ${n(y)}`
       + ` S${n(b + dir * over * 0.6)} ${n(y - h * 0.07)} ${n(b + dir * over)} ${n(y - h * 0.06)} L${n(b + dir * over)} ${VH}Z`;
}
/** A line that follows the plate's leading edge, set in from it. */
function rib({ a, b, h, dir }: Plate, at: number) {
  const w = Math.abs(b - a), y = VH - h, x = a + dir * w * at, r = Math.min(w * 0.62, h * 0.55);
  return `M${n(x)} ${VH} L${n(x + dir * w * 0.02)} ${n(y + r)} C${n(x + dir * w * 0.03)} ${n(y + r * 0.46)} ${n(x + dir * w * 0.14)} ${n(y + r * 0.14)} ${n(x + dir * w * 0.42)} ${n(y + 2)}`;
}

export function Arena() {
  const right = side(1, 7, 74, 1.36, 104, 1.30);
  const left = side(-1, 6, 70, 1.30, 104, 1.13);
  return (
    <svg className="arena" viewBox={`0 0 ${VW} ${VH}`} preserveAspectRatio="xMaxYMax slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="plate-r" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" className="p-hi" /><stop offset=".30" className="p-mid" /><stop offset=".72" className="p-lo" /><stop offset="1" className="p-gap" />
        </linearGradient>
        <linearGradient id="plate-l" x1="1" x2="0" y1="0" y2="0">
          <stop offset="0" className="p-hi" /><stop offset=".34" className="p-mid" /><stop offset=".80" className="p-lo" /><stop offset="1" className="p-gap" />
        </linearGradient>
        <filter id="brushed" x="0" y="0" width="1" height="1">
          <feTurbulence type="fractalNoise" baseFrequency=".0035 .085" numOctaves="4" seed="8" />
          <feColorMatrix values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  0 0 0 3.4 -1.5" />
          <feComposite operator="in" in2="SourceAlpha" />
        </filter>
      </defs>
      {[...left, ...right].map(p => {
        const w = Math.abs(p.b - p.a), gap = 5 + w * 0.075;
        return (
          <g key={`${p.dir}${p.k}`}>
            <path className="gap" d={shape(p)} />
            <path d={shape(p, gap, gap * 0.35)} fill={p.dir > 0 ? 'url(#plate-r)' : 'url(#plate-l)'} />
            <path className="streaks" d={shape(p, gap, gap * 0.35)} filter="url(#brushed)" />
            {p.k > 0 && <path className="seam" d={rib(p, 0.44)} strokeWidth={n(1.5 + w * 0.028)} />}
            {p.k > 1 && <path className="lamps" d={rib(p, 0.115 + gap / w * 0.4)} />}
          </g>
        );
      })}
    </svg>
  );
}
