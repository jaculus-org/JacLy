import { X } from 'lucide-react';
import { type FormEvent, useId, useState } from 'react';
import { m } from '@/core/paraglide/messages';
import { Button } from '@/ui/components/button';
import { Input } from '@/ui/components/input';
import { useConsolePlotter } from './plotter-context';
import {
  MAX_PLOT_SAMPLES,
  MAX_PLOT_SECONDS,
  MAX_SAMPLE_INTERVAL_SECONDS,
  type PlotterRangeSettings,
} from './plotter-range-settings';

const selectClass = 'h-8 w-full rounded-lg border border-input bg-background px-2 text-sm';

export function PlotterRangeForm({ onClose }: { onClose: () => void }) {
  const { meta, actions } = useConsolePlotter();
  const [mode, setMode] = useState(meta.range.mode);
  const hintId = useId();
  const modeHint = {
    time: m.chart_range_time_hint,
    samples: m.chart_range_samples_hint,
    expected: m.chart_range_expected_hint,
  }[mode]();

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const range: PlotterRangeSettings = { ...meta.range, mode };
    if (mode === 'time') range.seconds = Number(values.get('seconds'));
    else range.count = Number(values.get('count'));
    if (mode === 'expected') range.intervalSeconds = Number(values.get('interval'));
    if (mode === 'samples') range.scale = values.get('scale') === 'time' ? 'time' : 'index';
    actions.setRange(range);
    onClose();
  }

  return (
    <form onSubmit={apply} className="grid w-full gap-2 rounded-md border p-2 text-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium">{m.chart_range_settings()}</span>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          aria-label={m.chart_range_close()}
          onClick={onClose}
        >
          <X />
        </Button>
      </div>
      <label className="grid gap-1">
        {m.chart_range_mode()}
        <select
          className={selectClass}
          aria-describedby={`${hintId}-mode`}
          value={mode}
          onChange={(event) => setMode(event.target.value as PlotterRangeSettings['mode'])}
        >
          <option value="time">{m.chart_range_time()}</option>
          <option value="samples">{m.chart_range_samples()}</option>
          <option value="expected">{m.chart_range_expected()}</option>
        </select>
      </label>
      <p id={`${hintId}-mode`} className="text-xs text-muted-foreground">
        {modeHint}
      </p>
      {mode === 'time' ? (
        <label key="seconds" className="grid gap-1">
          {m.chart_range_seconds()}
          <Input
            name="seconds"
            type="number"
            min={1}
            max={MAX_PLOT_SECONDS}
            required
            defaultValue={meta.range.seconds}
          />
        </label>
      ) : (
        <label key="count" className="grid gap-1">
          {m.chart_range_count()}
          <Input
            name="count"
            type="number"
            min={1}
            max={MAX_PLOT_SAMPLES}
            required
            defaultValue={meta.range.count}
          />
        </label>
      )}
      {mode === 'expected' && (
        <label className="grid gap-1">
          {m.chart_range_interval()}
          <Input
            name="interval"
            type="number"
            min={0.001}
            max={MAX_SAMPLE_INTERVAL_SECONDS}
            step={0.001}
            required
            defaultValue={meta.range.intervalSeconds}
          />
        </label>
      )}
      {mode === 'samples' && (
        <>
          <label className="grid gap-1">
            {m.chart_range_scale()}
            <select
              name="scale"
              className={selectClass}
              defaultValue={meta.range.scale}
              aria-describedby={`${hintId}-scale`}
            >
              <option value="index">{m.chart_range_index()}</option>
              <option value="time">{m.chart_range_timestamps()}</option>
            </select>
          </label>
          <p id={`${hintId}-scale`} className="text-xs text-muted-foreground">
            {m.chart_range_scale_hint()}
          </p>
        </>
      )}
      <Button type="submit" size="sm" className="justify-self-start">
        {m.chart_range_apply()}
      </Button>
    </form>
  );
}
