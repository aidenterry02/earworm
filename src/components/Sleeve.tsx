import { memo, useId, type ReactNode } from 'react';
import { hash, seeded } from '../lib/format';

/** Generated record sleeve. The same seed always gives the same artwork. */
type Palette = [ground: string, first: string, second: string, third: string];

const PALETTES: Palette[] = [
  ['#C8452B', '#F2C14E', '#2B1B17', '#F7E7CE'],
  ['#1F4E5F', '#F08A4B', '#F4E9CD', '#0F2A33'],
  ['#D9A441', '#7A2E1D', '#2F4B3C', '#F5E9D0'],
  ['#2F3E2E', '#E3B23C', '#D8572A', '#EDE6D3'],
  ['#5B2A3C', '#E98A5B', '#F3D9B1', '#2A121C'],
  ['#D7CDB8', '#21409A', '#D8432E', '#17181C'],
  ['#26315F', '#E7A9A0', '#F3D35E', '#141A38'],
  ['#B7BFA9', '#1D1D20', '#E0592A', '#F1EDE0'],
];

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

const PATTERNS: ((p: Palette, random: () => number) => ReactNode)[] = [
  // Quarter-circle grooves from one corner
  ([, a, b, c]) => range(7).map((i) => <circle key={i} cx="0" cy="100" r={98 - i * 14} fill={[a, b, c][i % 3]} />),
  // Low sun cut by blinds
  ([ground, a, b]) => (
    <>
      <rect y="66" width="100" height="34" fill={b} />
      <circle cx="50" cy="52" r="33" fill={a} />
      {range(6).map((i) => <rect key={i} y={54 + i * 6} width="100" height={1 + i * 0.7} fill={i < 2 ? ground : b} />)}
    </>
  ),
  // Speaker mesh swelling from the middle
  ([, a, b], random) => {
    const [x, y] = [3 + random() * 3, 3 + random() * 3];
    return range(100).map((i) => {
      const [cx, cy] = [i % 10, Math.floor(i / 10)];
      const d = Math.hypot(cx - x, cy - y);
      return <circle key={i} cx={5 + cx * 10} cy={5 + cy * 10} r={Math.max(0.9, 4.9 - d * 0.62)} fill={d < 2.4 ? b : a} />;
    });
  },
  // Poster stripes with an offset block
  ([, a, b, c], random) => (
    <>
      {range(8).map((i) => <rect key={i} x={i * 12.5} width={2 + i * 1.3} height="100" fill={i % 3 === 1 ? b : a} />)}
      <circle cx={34 + random() * 30} cy="62" r="20" fill={c} />
    </>
  ),
  // Stacked waves
  ([, a, b, c], random) => {
    const phase = random() * 6;
    return range(8).map((i) => {
      const y = 24 + i * 10;
      const pts = range(21).map((x) => `${x * 5},${(y + Math.sin(x * 0.55 + phase + i * 0.7) * (9 - i * 0.6)).toFixed(1)}`);
      return <polygon key={i} points={`0,100 ${pts.join(' ')} 100,100`} fill={[a, b, c, a, c, b, a, b][i]} />;
    });
  },
  // Paper lanterns: overlapping lens shapes
  ([, a, b, c]) => (
    <>
      <circle cx="36" cy="40" r="28" fill={a} />
      <circle cx="66" cy="62" r="28" fill={b} />
      <path d="M38.2 67.9 A28 28 0 0 1 63.8 34.1 A28 28 0 0 1 38.2 67.9Z" fill={c} />
    </>
  ),
  // Off-centre rings
  ([, a, b]) => (
    <>
      {range(11).map((i) => <circle key={i} cx={50 + i * 1.6} cy={50 - i * 1.6} r={46 - i * 4.2} fill="none" stroke={a} strokeWidth="1.7" />)}
      <circle cx="68" cy="32" r="4.5" fill={b} />
    </>
  ),
  // Converging road
  ([, a, b, c]) => (
    <>
      <rect width="100" height="42" fill={c} />
      {range(5).map((i) => <polygon key={i} points={`50,42 ${-60 + i * 48},100 ${-34 + i * 48},100`} fill={i % 2 ? b : a} />)}
      <circle cx="74" cy="22" r="9" fill={b} />
    </>
  ),
];

/** The demo records each get a hand-picked design; everything else is chosen from the id. */
const PICKED: Record<string, [pattern: number, palette: number]> = {
  'corner-store-halo': [0, 0],
  'glasshouse-4am': [3, 1],
  'kiosk-dub': [2, 3],
  'ninety-second-summer': [1, 4],
  'wet-concrete': [6, 7],
  'paper-lanterns': [5, 6],
  'slow-elevator': [4, 2],
  'motorik-postcard': [7, 5],
};

export const Sleeve = memo(function Sleeve({ seed, className = '' }: { seed: string; className?: string }) {
  const clip = useId();
  const h = hash(seed);
  const [pattern, palette] = PICKED[seed] ?? [h % PATTERNS.length, (h >>> 8) % PALETTES.length];
  const colors = PALETTES[palette];
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={`block aspect-square rounded-[2px] ${className}`}>
      <clipPath id={clip}>
        <rect width="100" height="100" />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <rect width="100" height="100" fill={colors[0]} />
        {PATTERNS[pattern](colors, seeded(h))}
        <rect width="1.2" height="100" fill="#000" opacity="0.25" />
      </g>
    </svg>
  );
});

/** The record that slides out of a sleeve. */
export const Disc = memo(function Disc({ seed, spinning, className = '' }: { seed: string; spinning: boolean; className?: string }) {
  const h = hash(seed);
  const label = PALETTES[PICKED[seed]?.[1] ?? (h >>> 8) % PALETTES.length];
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={`block aspect-square ${spinning ? 'animate-platter' : ''} ${className}`}>
      <circle cx="50" cy="50" r="49.5" fill="#060607" stroke="#5A5A63" strokeWidth="1" />
      {[44, 40, 36, 32, 28, 24].map((r) => (
        <circle key={r} cx="50" cy="50" r={r} fill="none" stroke="#34343A" strokeWidth="0.8" />
      ))}
      {/* Light catching the grooves, so the spin is visible */}
      <path d="M50 50 L92 26 A48 48 0 0 1 98 44Z M50 50 L8 74 A48 48 0 0 1 2 56Z" fill="#fff" opacity="0.13" />
      <circle cx="50" cy="50" r="17" fill={label[1]} />
      <path d="M50 33 A17 17 0 0 1 67 50 L50 50Z" fill={label[2]} />
      <circle cx="50" cy="50" r="2" fill="#0E0E10" />
    </svg>
  );
});
