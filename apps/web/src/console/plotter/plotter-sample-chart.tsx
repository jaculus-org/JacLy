import {
  getChartWindow,
  getSamplePlotPoints,
  type PlotPoint,
  type SampleRange,
} from '@jaculus/telemetry-plotter';
import type { Chart, ChartData, ChartOptions } from 'chart.js';
import { ArrowLeft, ArrowRight, Maximize, ZoomIn, ZoomOut } from 'lucide-react';
import { type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import { Line } from 'react-chartjs-2';
import { m } from '@/core/paraglide/messages';
import { useJacDevice } from '@/device';
import { Button } from '@/ui/components/button';
import { Card } from '@/ui/components/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/ui/components/dropdown-menu';
import { DATASET_COLORS, STREAMING_DELAY_MS, seriesStyle } from './plotter-chart-config';
import { useConsolePlotter } from './plotter-context';
import { type ReadVisibleTelemetry, readChartTelemetry } from './plotter-export';
import { clampViewport, type PlotterViewport, panViewport, zoomViewport } from './plotter-viewport';

const clockFormat = new Intl.DateTimeFormat(undefined, {
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
});

export function PlotterSampleChart({
  visible,
}: {
  visible: RefObject<ReadVisibleTelemetry | null>;
}) {
  const { state, meta, actions } = useConsolePlotter();
  const {
    state: { connectionStatus },
  } = useJacDevice();
  const [now, setNow] = useState(Date.now);
  const [viewport, setViewport] = useState<PlotterViewport | null>(null);
  const { mode, count, intervalSeconds, scale } = meta.range;

  useEffect(() => {
    if (mode !== 'expected' || state.paused || connectionStatus !== 'connected') return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [mode, state.paused, connectionStatus]);

  useEffect(() => {
    if (!state.paused) setViewport(null);
  }, [state.paused]);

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
  const chart = useRef<Chart<'line', PlotPoint[]> | null>(null);
  useEffect(() => {
    visible.current = () =>
      readChartTelemetry(chart.current, timeScale ? undefined : state.history);
    return () => {
      visible.current = null;
    };
  }, [state.history, timeScale, visible]);
  const chartWindow = mode === 'expected' ? getChartWindow(count * intervalMs, timestamp) : null;
  const domain = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;
    for (const { data: points } of data.datasets) {
      for (const { x } of points) {
        min = Math.min(min, x);
        max = Math.max(max, x);
      }
    }
    return min < max ? { min, max } : null;
  }, [data]);
  const bounds = chartWindow && domain ? { min: chartWindow.start, max: chartWindow.end } : domain;
  const view = state.paused && viewport && bounds ? clampViewport(viewport, bounds) : bounds;
  const minimumSpan = mode === 'expected' ? intervalMs : 1;
  const cropped = Boolean(view && bounds && (view.min > bounds.min || view.max < bounds.max));

  const setView = (next: PlotterViewport) => {
    if (!state.paused) actions.togglePause();
    setViewport(next);
  };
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
        min: cropped ? view?.min : chartWindow?.start,
        max: cropped ? view?.max : chartWindow?.end,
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
    <Card className="flex min-h-0 flex-1 gap-1 p-2">
      {view && bounds && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              size="icon-sm"
              variant={cropped ? 'secondary' : 'ghost'}
              className="h-7 shrink-0 self-end"
              aria-label={m.chart_navigation()}
            >
              <ZoomIn />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuItem
              disabled={view.max - view.min <= minimumSpan}
              onSelect={(event) => {
                event.preventDefault();
                setView(zoomViewport(view, bounds, 0.5, minimumSpan));
              }}
            >
              <ZoomIn />
              {m.chart_zoom_in()}
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!cropped}
              onSelect={(event) => {
                event.preventDefault();
                setView(zoomViewport(view, bounds, 2, minimumSpan));
              }}
            >
              <ZoomOut />
              {m.chart_zoom_out()}
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={view.min <= bounds.min}
              onSelect={(event) => {
                event.preventDefault();
                setView(panViewport(view, bounds, -1));
              }}
            >
              <ArrowLeft />
              {m.chart_pan_left()}
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={view.max >= bounds.max}
              onSelect={(event) => {
                event.preventDefault();
                setView(panViewport(view, bounds, 1));
              }}
            >
              <ArrowRight />
              {m.chart_pan_right()}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem disabled={!cropped} onSelect={() => setViewport(null)}>
              <Maximize />
              {m.chart_view_reset()}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <div className="min-h-[260px] flex-1">
        <Line ref={chart} data={data} options={options} />
      </div>
    </Card>
  );
}
