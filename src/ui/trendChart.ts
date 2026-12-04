import type { TrendPoint } from '../stats';
import { fmtDate, h, svg } from './dom';

const W = 340, H = 170, L = 34, R = 58, T = 10, B = 22;
type Key = 's' | 'sh' | 'control';
const SERIES: Array<{ key: Key; label: string; cls: string }> = [
  { key: 's', label: '/s/', cls: 's1' },
  { key: 'sh', label: '/sh/', cls: 's2' },
  { key: 'control', label: 'Control', cls: 'ref' },
];

/** Miss rate per session: /s/ and /sh/ lines, control words as a dashed reference line. */
export function trendChart(points: TrendPoint[]): HTMLElement {
  if (points.length === 0) return h('p', { class: 'muted' }, 'No sessions in this range.');
  const x = (i: number) => (points.length === 1 ? L + (W - L - R) / 2 : L + (i * (W - L - R)) / (points.length - 1));
  const y = (v: number) => T + (1 - v) * (H - T - B);
  const plot = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'trend', role: 'img', 'aria-label': 'Miss rate per session for /s/, /sh/ and control words' });

  for (const v of [0, 0.5, 1]) {
    plot.append(svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'gridline' }));
    plot.append(svg('text', { x: L - 6, y: y(v) + 4, class: 'axis', 'text-anchor': 'end' }, `${v * 100}%`));
  }
  plot.append(svg('text', { x: L, y: H - 6, class: 'axis' }, fmtDate(points[0].startedAt)));
  if (points.length > 1) plot.append(svg('text', { x: W - R, y: H - 6, class: 'axis', 'text-anchor': 'end' }, fmtDate(points[points.length - 1].startedAt)));

  // Draw the reference first so the /s/ and /sh/ lines sit on top.
  const labels: Array<{ text: string; x: number; y: number }> = [];
  for (const s of [SERIES[2], SERIES[1], SERIES[0]]) {
    const pts = points.map((p, i) => [p[s.key], i] as const).filter(([v]) => v !== null) as Array<[number, number]>;
    if (!pts.length) continue;
    if (pts.length > 1) plot.append(svg('polyline', { points: pts.map(([v, i]) => `${x(i)},${y(v)}`).join(' '), class: `line ${s.cls}` }));
    for (const [v, i] of pts) plot.append(svg('circle', { cx: x(i), cy: y(v), r: s.key === 'control' ? 3 : 4, class: `dot ${s.cls}` }));
    const [lv, li] = pts[pts.length - 1];
    labels.push({ text: s.label, x: x(li) + 8, y: y(lv) + 4 });
  }
  // Direct labels at the line ends, pushed apart so they never overlap.
  labels.sort((a, b) => a.y - b.y);
  for (let i = 1; i < labels.length; i++) labels[i].y = Math.max(labels[i].y, labels[i - 1].y + 13);
  const overflow = labels.length ? labels[labels.length - 1].y - (H - B + 4) : 0;
  if (overflow > 0) labels.forEach((l) => { l.y -= overflow; });
  for (const l of labels) plot.append(svg('text', { x: l.x, y: l.y, class: 'direct' }, l.text));

  const cross = svg('line', { y1: T, y2: H - B, class: 'cross', visibility: 'hidden' });
  plot.append(cross);
  const readout = h('p', { class: 'readout muted small', 'aria-live': 'polite' }, 'Tap the chart to see a session.');
  const pctTxt = (v: number | null) => (v === null ? '–' : `${Math.round(v * 100)}%`);
  const pick = (e: PointerEvent) => {
    const r = plot.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    points.forEach((_, i) => { if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i; });
    const p = points[best];
    cross.setAttribute('x1', String(x(best))); cross.setAttribute('x2', String(x(best))); cross.setAttribute('visibility', 'visible');
    readout.textContent = `${fmtDate(p.startedAt)}: /s/ ${pctTxt(p.s)} · /sh/ ${pctTxt(p.sh)} · control ${pctTxt(p.control)} missed`;
  };
  plot.addEventListener('pointerdown', pick);
  plot.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) pick(e); });

  const legend = h('div', { class: 'legend' }, SERIES.map((s) => h('span', null, h('i', { class: `key ${s.cls}` }), s.key === 'control' ? 'Control words (reference)' : `${s.label} words`)));
  return h('figure', { class: 'chart' }, legend, plot, readout);
}
