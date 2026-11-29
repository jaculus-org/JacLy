import { ConsolePlotterChart } from './plotter-chart';
import { useConsolePlotter } from './plotter-context';
import { ConsolePlotterProvider } from './plotter-provider';
import { PlotterSampleChart } from './plotter-sample-chart';
import { ConsolePlotterToolbar } from './plotter-toolbar';

function PlotterChart() {
  const { meta } = useConsolePlotter();
  return meta.range.mode === 'time' ? <ConsolePlotterChart /> : <PlotterSampleChart />;
}

export function ChartPanel() {
  return (
    <ConsolePlotterProvider>
      <div className="flex h-full min-h-0 flex-col gap-1.5 p-1.5">
        <ConsolePlotterToolbar />
        <PlotterChart />
      </div>
    </ConsolePlotterProvider>
  );
}
