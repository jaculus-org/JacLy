import type { ReactNode } from 'react';
import { WokwiSimulatorContext, type WokwiSimulatorState } from './context';

interface WokwiSimulatorProviderProps {
  hasDevice: boolean;
  isWokwiConnection: boolean;
  isInitializing: boolean;
  bootState?: WokwiSimulatorState['bootState'];
  children: ReactNode;
}

export function WokwiSimulatorProvider({
  hasDevice,
  isWokwiConnection,
  isInitializing,
  bootState,
  children,
}: WokwiSimulatorProviderProps) {
  return (
    <WokwiSimulatorContext.Provider
      value={{
        state: { hasDevice, isWokwiConnection, isInitializing, bootState },
      }}
    >
      {children}
    </WokwiSimulatorContext.Provider>
  );
}
