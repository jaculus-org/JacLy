import type { WokwiBootState } from '@jaculus/wokwi';
import { AlertCircle, Loader2 } from 'lucide-react';
import { m } from '@/core/paraglide/messages';
import { Card } from '@/ui/components/card';

interface WokwiSimulatorLoadingProps {
  bootState: Exclude<WokwiBootState, 'ready'>;
}

export function WokwiSimulatorLoading({ bootState }: WokwiSimulatorLoadingProps) {
  const pending = bootState === 'preparing' || bootState === 'booting';
  const label = {
    preparing: m.wokwi_initializing,
    booting: m.wokwi_booting,
    failed: m.wokwi_boot_failed,
    timeout: m.wokwi_boot_timeout,
  }[bootState]();

  return (
    <div
      role="status"
      className={
        pending
          ? 'pointer-events-none absolute inset-0 flex items-center justify-center bg-background/60'
          : 'pointer-events-none absolute inset-x-0 bottom-0 flex justify-center'
      }
    >
      <Card className="m-2 flex flex-row items-center gap-2 p-3">
        {pending ? (
          <Loader2 className="h-5 w-5 shrink-0 animate-spin text-muted-foreground" aria-hidden />
        ) : (
          <AlertCircle className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
        )}
        <p className="text-sm font-medium">{label}</p>
      </Card>
    </div>
  );
}
