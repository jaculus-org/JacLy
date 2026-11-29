import {
  getChartWindow,
  getSamplePlotPoints,
  type PlotPoint,
  type SampleRange,
} from '@jaculus/telemetry-plotter';
import type { ChartData, ChartOptions } from 'chart.js';
import { useEffect, useMemo, useState } from 'react';
import { Line } from 'react-chartjs-2';
import { m } from '@/core/paraglide/messages';
import { useJacDevice } from '@/device';
import { Card } from '@/ui/components/card';
import { DATASET_COLORS, STREAMING_DELAY_MS, seriesStyle } from './plotter-chart-config';
import { useConsolePlotter } from './plotter-context';

const clockFormat = new Intl.DateTimeFormat(undefined, {
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
});

export function PlotterSampleChart() {
  const { state, meta } = useConsolePlotter();
  const {
    state: { connectionStatus },
  } = useJacDevice();
  const [now, setNow] = useState(Date.now);
  const { mode, count, intervalSeconds, scale } = meta.range;

  useEffect(() => {
    if (mode !== 'expected' || state.paused || connectionStatus !== 'connected') return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [mode, state.paused, connectionStatus]);

  const timestamp = (state.pausedAt ?? now) - STREAMING_DELAY_MS;
  const intervalMs = intervalSeconds * 1000;
  const data = useMemo<ChartData<'line', PlotPoint[]>>(() => {
    const range: SampleRange =
      mode === 'expected' ? { mode, count, intervalMs } : { mode: 'samples', count, scale };
    return {
      datasets: state.selectedKeys.map((key, index) => ({
        ...seriesStyle(key, DATASET_COLORS[index % DATASET_COLORS.length]),
        data: getSamplePlotPoints(state.history[key] ?? [], range, timestamp),
        spanGaps: false,
        pointRadius: 2,
        tension: 0,
      })),
    };
  }, [mode, count, intervalMs, scale, timestamp, state.history, state.selectedKeys]);

  const timeScale = mode === 'expected' || scale === 'time';
  const chartWindow = mode === 'expected' ? getChartWindow(count * intervalMs, timestamp) : null;
  const options: ChartOptions<'line'> = {
    animation: false,
    maintainAspectRatio: false,
    parsing: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          title: (items) => {
            const point = items[0]?.parsed.x;
            return point == null ? '' : timeScale ? clockFormat.format(point) : String(point);
          },
        },
      },
    },
    scales: {
      x: {
        type: 'linear',
        min: chartWindow?.start,
        max: chartWindow?.end,
        ticks: {
          maxTicksLimit: 4,
          precision: timeScale ? undefined : 0,
          callback: (value) => (timeScale ? clockFormat.format(Number(value)) : value),
        },
      },
      y: { grace: '5%', ticks: { maxTicksLimit: 6 } },
    },
  };

  if (!state.availableKeys.length || !state.selectedKeys.length) {
    return (
      <Card className="flex flex-1 items-center justify-center p-4 text-sm text-muted-foreground">
        {state.availableKeys.length ? m.chart_panel_empty_selection() : m.chart_panel_empty()}
      </Card>
    );
  }

  return (
    <Card className="flex min-h-0 flex-1 p-2">
      <div className="min-h-[260px] flex-1">
        <Line data={data} options={options} />
      </div>
    </Card>
  );
}
