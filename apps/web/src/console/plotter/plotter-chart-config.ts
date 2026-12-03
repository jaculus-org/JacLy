import {
  getVisiblePoints,
  type KeyValueHistoryMap,
  type ParsedValue,
} from '@jaculus/telemetry-plotter';
import type { Chart, ChartDataset, Point } from 'chart.js';

export const DATASET_COLORS = [
  '#2563eb',
  '#16a34a',
  '#ea580c',
  '#7c3aed',
  '#dc2626',
  '#0891b2',
  '#ca8a04',
  '#db2777',
];

export const STREAMING_DELAY_MS = 100;

export type PlotterChart = Chart<'line', (number | Point | null)[], unknown>;
export type PlotterDataset = ChartDataset<'line', { x: number; y: number }[]>;

export interface PausedChartSnapshot {
  history: KeyValueHistoryMap;
  pausedAt: number | null;
}

export function toFillColor(color: string): string {
  return `${color}22`;
}

export function seriesStyle(key: string, color: string) {
  return {
    label: key,
    borderColor: color,
    backgroundColor: toFillColor(color),
    fill: true,
    borderWidth: 2,
    cubicInterpolationMode: 'monotone' as const,
    pointRadius: 0,
    tension: 0.28,
  };
}

export function createDataset(key: string, color: string, points: ParsedValue[]): PlotterDataset {
  return {
    ...seriesStyle(key, color),
    data: points.map(({ timestamp, value }) => ({ x: timestamp, y: value })),
  };
}

export function syncDatasets(
  chart: PlotterChart,
  history: KeyValueHistoryMap,
  selectedKeys: string[],
  durationMs: number,
  pausedAt: number | null,
  isPaused: boolean,
) {
  const endTimestamp = (isPaused ? (pausedAt ?? Date.now()) : Date.now()) - STREAMING_DELAY_MS;
  chart.data.datasets = selectedKeys.map((key, index) =>
    createDataset(
      key,
      DATASET_COLORS[index % DATASET_COLORS.length],
      getVisiblePoints(history, key, durationMs, endTimestamp),
    ),
  );
}
