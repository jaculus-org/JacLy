import { DEFAULT_WINDOW_DURATION_MS } from '@jaculus/telemetry-plotter';

export const MAX_PLOT_SECONDS = 86400;
export const MAX_PLOT_SAMPLES = 5000;
export const MAX_SAMPLE_INTERVAL_SECONDS = 60;

export interface PlotterRangeSettings {
  mode: 'time' | 'samples' | 'expected';
  seconds: number;
  count: number;
  intervalSeconds: number;
  scale: 'index' | 'time';
}

const storageKey = 'jacly:plotter-range:v1';

function validNumber(value: unknown, max: number, fallback: number, integer = true) {
  return typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= (integer ? 1 : 0.001) &&
    value <= max &&
    (!integer || Number.isInteger(value))
    ? value
    : fallback;
}

export function readPlotterRange(durationMs = DEFAULT_WINDOW_DURATION_MS): PlotterRangeSettings {
  const defaults: PlotterRangeSettings = {
    mode: 'time',
    seconds: durationMs / 1000,
    count: 500,
    intervalSeconds: 1,
    scale: 'index',
  };

  try {
    const stored: Partial<PlotterRangeSettings> = JSON.parse(
      localStorage.getItem(storageKey) ?? '{}',
    );
    return {
      mode: stored.mode === 'expected' || stored.mode === 'samples' ? stored.mode : defaults.mode,
      seconds: validNumber(stored.seconds, MAX_PLOT_SECONDS, defaults.seconds),
      count: validNumber(stored.count, MAX_PLOT_SAMPLES, defaults.count),
      intervalSeconds: validNumber(
        stored.intervalSeconds,
        MAX_SAMPLE_INTERVAL_SECONDS,
        defaults.intervalSeconds,
        false,
      ),
      scale: stored.scale === 'time' ? 'time' : defaults.scale,
    };
  } catch {
    return defaults;
  }
}

export function savePlotterRange(range: PlotterRangeSettings): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(range));
  } catch {
    // The in-memory setting still applies when browser storage is unavailable.
  }
}
