import type { KeyValueHistoryMap, ParsedValue } from './key-value-types.js';
import type { PlotPoint } from './sample-range.js';

export interface PlottedTelemetrySeries {
  key: string;
  points: readonly PlotPoint[];
  // Ordinal charts use one-based sample positions instead of timestamps.
  ordinalSamples?: readonly ParsedValue[];
}

export function getPlottedTelemetry(
  series: readonly PlottedTelemetrySeries[],
  bounds: { min: number; max: number },
): KeyValueHistoryMap {
  return Object.fromEntries(
    series.map(({ key, points, ordinalSamples }) => {
      const offset = ordinalSamples ? ordinalSamples.length - points.length : 0;
      const samples: ParsedValue[] = [];
      for (const { x, y } of points) {
        if (y === null || x < bounds.min || x > bounds.max) continue;
        const timestamp = ordinalSamples ? ordinalSamples[offset + x - 1]?.timestamp : x;
        if (timestamp !== undefined) samples.push({ timestamp, value: y });
      }
      return [key, samples];
    }),
  );
}

function csvCell(value: string) {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/** Emit one column per series and preserve multiple samples with the same timestamp. */
export function telemetryToCsv(history: KeyValueHistoryMap, timeZone?: string): string | undefined {
  const columns = Object.keys(history).sort();
  const rows = new Map<number, Map<number, number[]>>();

  for (const [column, key] of columns.entries()) {
    for (const { timestamp, value } of history[key]) {
      let row = rows.get(timestamp);
      if (!row) {
        row = new Map();
        rows.set(timestamp, row);
      }
      let values = row.get(column);
      if (!values) {
        values = [];
        row.set(column, values);
      }
      values.push(value);
    }
  }

  if (!rows.size) return undefined;
  const clock = new Intl.DateTimeFormat('en-GB', { timeZone, timeZoneName: 'longOffset' });
  const lines = [['time (local)', ...columns].map(csvCell).join(',')];
  for (const [timestamp, row] of [...rows].sort(([left], [right]) => left - right)) {
    const zone = clock.formatToParts(timestamp).find((part) => part.type === 'timeZoneName');
    const offset = zone?.value.slice(3) || '+00:00';
    const [hours, minutes] = offset.slice(1).split(':').map(Number);
    const offsetMinutes = (offset.startsWith('-') ? -1 : 1) * (hours * 60 + minutes);
    const time = new Date(timestamp + offsetMinutes * 60_000).toISOString().replace('Z', offset);
    const count = Math.max(...[...row.values()].map((values) => values.length));
    for (let index = 0; index < count; index += 1) {
      lines.push([time, ...columns.map((_, column) => row.get(column)?.[index] ?? '')].join(','));
    }
  }
  return `${lines.join('\r\n')}\r\n`;
}
