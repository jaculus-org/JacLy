import { type RefObject, useRef } from 'react';
import { ConsolePlotterChart } from './plotter-chart';
import { useConsolePlotter } from './plotter-context';
import type { ReadVisibleTelemetry } from './plotter-export';
import { ConsolePlotterProvider } from './plotter-provider';
import { PlotterSampleChart } from './plotter-sample-chart';
import { ConsolePlotterToolbar } from './plotter-toolbar';

function PlotterChart({ visible }: { visible: RefObject<ReadVisibleTelemetry | null> }) {
  const { meta } = useConsolePlotter();
  const { mode, count, intervalSeconds, scale } = meta.range;
  return mode === 'time' ? (
    <ConsolePlotterChart visible={visible} />
  ) : (
    <PlotterSampleChart visible={visible} key={`${mode}:${count}:${intervalSeconds}:${scale}`} />
  );
}

export function ChartPanel() {
  const visible = useRef<ReadVisibleTelemetry | null>(null);
  return (
    <ConsolePlotterProvider>
      <div className="flex h-full min-h-0 flex-col gap-1.5 p-1.5">
        <ConsolePlotterToolbar visible={visible} />
        <PlotterChart visible={visible} />
      </div>
    </ConsolePlotterProvider>
  );
}
