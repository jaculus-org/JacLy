import type { KeyValueHistoryMap, KeyValueMap } from '@jaculus/telemetry-plotter';
import { createContext, useContext } from 'react';
import type { PlotterRangeSettings } from './plotter-range-settings';

export interface ConsolePlotterState {
  availableKeys: string[];
  history: KeyValueHistoryMap;
  latestEntries: KeyValueMap;
  paused: boolean;
  pausedAt: number | null;
  selectedKeys: string[];
}

export interface ConsolePlotterActions {
  clearConsole(): void;
  clearSelection(): void;
  selectAll(): void;
  setRange(range: PlotterRangeSettings): void;
  togglePause(): void;
  toggleSeries(key: string): void;
}

export interface ConsolePlotterMeta {
  durationMs: number;
  range: PlotterRangeSettings;
}

export interface ConsolePlotterContextValue {
  state: ConsolePlotterState;
  actions: ConsolePlotterActions;
  meta: ConsolePlotterMeta;
}

export const ConsolePlotterContext = createContext<ConsolePlotterContextValue | null>(null);

export function useConsolePlotter(): ConsolePlotterContextValue {
  const context = useContext(ConsolePlotterContext);
  if (!context) {
    throw new Error('ConsolePlotter.* components must be within ConsolePlotter.Provider');
  }
  return context;
}
