import type { ParsedValue } from './key-value-types.js';
import { getChartWindow } from './plot-window.js';

export type SampleRange =
  | { mode: 'samples'; count: number; scale: 'index' | 'time' }
  | { mode: 'expected'; count: number; intervalMs: number };

export interface PlotPoint {
  x: number;
  y: number | null;
}

export function getSamplePlotPoints(
  history: readonly ParsedValue[],
  range: SampleRange,
  endTimestamp: number,
): PlotPoint[] {
  if (!Number.isSafeInteger(range.count) || range.count < 1) return [];

  if (range.mode === 'samples') {
    return history.slice(-range.count).map((point, index) => ({
      x: range.scale === 'index' ? index + 1 : point.timestamp,
      y: point.value,
    }));
  }

  const { intervalMs, count } = range;
  if (!Number.isFinite(intervalMs) || intervalMs <= 0) return [];
  const { start, end } = getChartWindow(count * intervalMs, endTimestamp);
  const points: PlotPoint[] = [];
  for (const point of history) {
    if (point.timestamp < start || point.timestamp > end) continue;
    const previous = points.at(-1);
    // Allow ordinary sampling jitter before marking an expected sample as missing.
    if (previous && point.timestamp - previous.x > intervalMs * 1.5) {
      points.push({ x: previous.x + intervalMs, y: null });
    }
    points.push({ x: point.timestamp, y: point.value });
  }
  return points;
}
