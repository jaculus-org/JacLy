import { telemetryToCsv } from '@jaculus/telemetry-plotter';
import {
  CheckCheck,
  Download,
  Ellipsis,
  Pause,
  Play,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { enqueueSnackbar } from 'notistack';
import { memo, type RefObject, useState } from 'react';
import { m } from '@/core/paraglide/messages';
import { triggerDownload } from '@/project/services/download';
import { Button } from '@/ui/components/button';
import { Card } from '@/ui/components/card';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/ui/components/dropdown-menu';
import { useConsole } from '../console/console-context';
import { useConsolePlotter } from './plotter-context';
import type { ReadVisibleTelemetry } from './plotter-export';
import { PlotterRangeForm } from './plotter-range-form';

function formatValue(value: number): string {
  if (Number.isInteger(value)) return value.toString();
  return value.toFixed(2).replace(/\.?0+$/, '');
}

export const ConsolePlotterToolbar = memo(function ConsolePlotterToolbar({
  visible,
}: {
  visible: RefObject<ReadVisibleTelemetry | null>;
}) {
  const { state, actions } = useConsolePlotter();
  const { state: consoleState } = useConsole();
  const [rangeOpen, setRangeOpen] = useState(false);

  const exportCsv = (scope: 'visible' | 'all') => {
    const csv = telemetryToCsv(
      scope === 'all' ? consoleState.keyValueHistory : (visible.current?.() ?? {}),
    );
    if (!csv) {
      enqueueSnackbar(m.chart_export_empty(), { variant: 'info' });
      return;
    }
    triggerDownload(
      new TextEncoder().encode(csv),
      `telemetry-${scope}.csv`,
      'text/csv;charset=utf-8',
    );
  };

  return (
    <Card className="gap-2 p-2">
      <div className="flex items-center justify-between gap-1.5">
        <Button
          size="sm"
          variant={state.paused ? 'outline' : 'default'}
          className="h-7 px-2"
          onClick={actions.togglePause}
        >
          {state.paused ? <Play /> : <Pause />}
          {state.paused ? m.chart_panel_resume() : m.chart_panel_pause()}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              size="icon-sm"
              variant="outline"
              className="h-7 shrink-0"
              aria-label={m.chart_menu()}
            >
              <Ellipsis />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem onSelect={() => setRangeOpen(true)}>
              <SlidersHorizontal />
              {m.chart_range_settings()}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={actions.selectAll} disabled={!state.availableKeys.length}>
              <CheckCheck />
              {m.chart_panel_select_all()}
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={actions.clearSelection}
              disabled={!state.selectedKeys.length}
            >
              <X />
              {m.chart_panel_clear_selection()}
            </DropdownMenuItem>
            {state.availableKeys.map((key) => (
              <DropdownMenuCheckboxItem
                key={key}
                checked={state.selectedKeys.includes(key)}
                onSelect={(event) => event.preventDefault()}
                onCheckedChange={() => actions.toggleSeries(key)}
              >
                <span className="truncate">{key}</span>
              </DropdownMenuCheckboxItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => exportCsv('visible')}
              disabled={!state.selectedKeys.length}
            >
              <Download />
              {m.chart_export_visible()}
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => exportCsv('all')}
              disabled={!Object.keys(consoleState.keyValueHistory).length}
            >
              <Download />
              {m.chart_export_all()}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onSelect={actions.clearConsole}
              disabled={!state.availableKeys.length}
            >
              <Trash2 />
              {m.chart_panel_clear_console()}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {rangeOpen && <PlotterRangeForm onClose={() => setRangeOpen(false)} />}

      {state.selectedKeys.length > 0 && (
        <div className="flex max-h-16 flex-wrap gap-1 overflow-auto">
          {state.selectedKeys.map((key) => {
            const latestValue = state.latestEntries[key]?.value;
            return (
              <Button
                key={key}
                size="sm"
                className="h-7 max-w-full gap-1.5 px-2 font-mono text-xs"
                aria-pressed
                onClick={() => actions.toggleSeries(key)}
              >
                <span className="truncate">{key}</span>
                {latestValue !== undefined && (
                  <span className="shrink-0 text-[10px] opacity-80">
                    {formatValue(latestValue)}
                  </span>
                )}
              </Button>
            );
          })}
        </div>
      )}
    </Card>
  );
});
