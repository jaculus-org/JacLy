import type { KeyValueHistoryMap } from './key-value-types.js';

export const DEFAULT_WINDOW_DURATION_MS = 30_000;

export function getChartWindow(durationMs: number, endTimestamp: number) {
  return { start: endTimestamp - durationMs, end: endTimestamp };
}

export function getVisiblePoints(
  history: KeyValueHistoryMap,
  key: string,
  durationMs: number,
  endTimestamp: number,
) {
  const chartWindow = getChartWindow(durationMs, endTimestamp);
  return (history[key] ?? []).filter(
    (point) => point.timestamp >= chartWindow.start && point.timestamp <= chartWindow.end,
  );
}
