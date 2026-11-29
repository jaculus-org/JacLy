import type { UploaderProgress } from '@jaculus/device';
import { Check, ChevronDown, CircleAlert, Loader2 } from 'lucide-react';
import { Popover } from 'radix-ui';
import { m } from '@/core/paraglide/messages';
import { Button } from '@/ui/components/button';
import { Progress } from '@/ui/components/progress';

export type FlashState =
  | { stage: 'preparing' | 'waiting' | 'starting' | 'done' | 'failed' }
  | { stage: 'syncing'; progress: UploaderProgress };

function statusText(state: FlashState) {
  switch (state.stage) {
    case 'preparing':
      return m.device_flash_preparing();
    case 'waiting':
      return m.device_flash_waiting();
    case 'starting':
      return m.device_flash_starting();
    case 'done':
      return m.device_flash_done();
    case 'failed':
      return m.device_build_flash_failed();
    case 'syncing': {
      const { phase, action } = state.progress;
      if (phase === 'getDirHashes') return m.device_flash_checking();
      if (action === 'delete') return m.device_flash_deleting();
      if (action === 'create-dir') return m.device_flash_creating();
      return m.device_flash_uploading();
    }
  }
}

export function FlashProgress({ state, active }: { state: FlashState; active: boolean }) {
  const status = statusText(state);
  const progress = state.stage === 'syncing' ? state.progress : null;
  const total = progress?.phase === 'uploadIfDifferent' && progress.total ? progress.total : null;
  const percent =
    progress && total ? Math.min(100, Math.floor((progress.current / total) * 100)) : null;
  const Icon = active ? Loader2 : state.stage === 'done' ? Check : CircleAlert;
  const detail =
    progress && total
      ? m.device_flash_steps({ current: progress.current, total })
      : progress?.phase === 'getDirHashes'
        ? m.device_flash_checked({ count: progress.current })
        : null;

  return (
    <Popover.Root modal={false}>
      <span role="status" className="sr-only">
        {status}
      </span>
      <Popover.Trigger asChild>
        <Button
          size={active ? 'sm' : 'icon-sm'}
          variant="outline"
          className={active ? 'relative h-8 overflow-hidden gap-1.5' : 'h-8'}
          aria-label={m.device_flash_details({ status })}
        >
          <Icon
            className={
              active
                ? 'animate-spin motion-reduce:animate-none'
                : state.stage === 'done'
                  ? 'text-green-600 dark:text-green-400'
                  : 'text-destructive'
            }
          />
          {active && (
            <>
              <span>{percent == null ? m.device_flash_in_progress() : `${percent}%`}</span>
              <ChevronDown className="opacity-60" />
              <span className="absolute inset-x-0 bottom-0 h-0.5 bg-muted" aria-hidden="true">
                <span
                  className="block h-full bg-primary transition-[width] motion-reduce:transition-none"
                  style={{ width: `${percent ?? 0}%` }}
                />
              </span>
            </>
          )}
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          aria-label={m.device_btn_build_flash()}
          className="z-50 w-72 max-w-(--radix-popover-content-available-width) space-y-2 rounded-xl border bg-popover p-3 text-popover-foreground shadow-lg"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium">{status}</p>
            {percent !== null && (
              <span className="text-xs tabular-nums text-muted-foreground">{percent}%</span>
            )}
          </div>
          {active &&
            (percent === null ? (
              <div
                className="h-1 animate-pulse rounded-full bg-primary/40 motion-reduce:animate-none"
                role="progressbar"
                aria-label={status}
              />
            ) : (
              <Progress value={percent} aria-label={status} />
            ))}
          {detail && <p className="text-xs tabular-nums text-muted-foreground">{detail}</p>}
          {progress?.filePath && (
            <p className="break-all font-mono text-xs text-muted-foreground">{progress.filePath}</p>
          )}
          {state.stage === 'failed' && (
            <p className="text-xs text-muted-foreground">{m.device_flash_failed_hint()}</p>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
