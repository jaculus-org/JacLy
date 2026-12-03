import { WokwiSimulatorProvider as WokwiSimulatorProviderBase } from '@jaculus/wokwi';
import { type ReactNode, useSyncExternalStore } from 'react';
import { useJacDevice } from '@/device';
import { getSimulatorStream } from '@/device/services/connection';

const subscribeWithoutSimulator = () => () => {};
const getNoBootState = () => undefined;

interface WokwiSimulatorProviderProps {
  children: ReactNode;
}

export function WokwiSimulatorProvider({ children }: WokwiSimulatorProviderProps) {
  const {
    state: { device, connectionType },
  } = useJacDevice();
  const stream = getSimulatorStream(device);
  const bootState = useSyncExternalStore(
    stream?.subscribeToBoot ?? subscribeWithoutSimulator,
    stream?.getBootState ?? getNoBootState,
  );

  return (
    <WokwiSimulatorProviderBase
      hasDevice={Boolean(device)}
      isWokwiConnection={connectionType === 'wokwi'}
      isInitializing={bootState === 'preparing' || bootState === 'booting'}
      bootState={bootState}
    >
      {children}
    </WokwiSimulatorProviderBase>
  );
}
