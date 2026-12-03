import { getPlottedTelemetry, type KeyValueHistoryMap } from '@jaculus/telemetry-plotter';

export type ReadVisibleTelemetry = () => KeyValueHistoryMap;

interface PlotterChartData {
  scales: Record<string, { min: number; max: number }>;
  data: { datasets: Array<{ label?: string; data: unknown[] }> };
  isDatasetVisible(index: number): boolean;
}

export function readChartTelemetry(
  chart: PlotterChartData | null | undefined,
  ordinal?: KeyValueHistoryMap,
) {
  const bounds = chart?.scales.x;
  if (!chart || !bounds) return {};

  return getPlottedTelemetry(
    chart.data.datasets.flatMap((dataset, index) => {
      if (!dataset.label || !chart.isDatasetVisible(index)) return [];
      // Both plotter charts use explicit {x, y} data with Chart.js parsing disabled.
      const points = dataset.data as Array<{ x: number; y: number | null }>;
      return [{ key: dataset.label, points, ordinalSamples: ordinal?.[dataset.label] }];
    }),
    bounds,
  );
}
