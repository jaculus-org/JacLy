import {
  cloneHistoryMap,
  DEFAULT_WINDOW_DURATION_MS,
  type KeyValueHistoryMap,
  type KeyValueMap,
} from '@jaculus/telemetry-plotter';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useConsole } from '../console/console-context';
import { ConsolePlotterContext, type ConsolePlotterContextValue } from './plotter-context';
import {
  type PlotterRangeSettings,
  readPlotterRange,
  savePlotterRange,
} from './plotter-range-settings';

interface PausedSnapshot {
  availableKeys: string[];
  history: KeyValueHistoryMap;
  latestEntries: KeyValueMap;
  pausedAt: number;
}

export interface ConsolePlotterProviderProps {
  children: ReactNode;
  durationMs?: number;
}

export function ConsolePlotterProvider({
  children,
  durationMs = DEFAULT_WINDOW_DURATION_MS,
}: ConsolePlotterProviderProps) {
  const { state: consoleState, actions: consoleActions } = useConsole();
  const [range, updateRange] = useState(() => readPlotterRange(durationMs));
  const [paused, setPaused] = useState(false);
  const [pausedSnapshot, setPausedSnapshot] = useState<PausedSnapshot | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const previousAvailableKeysRef = useRef<string[]>([]);

  const liveAvailableKeys = useMemo(
    () => Object.keys(consoleState.keyValueHistory).sort(),
    [consoleState.keyValueHistory],
  );

  const availableKeys = pausedSnapshot?.availableKeys ?? liveAvailableKeys;
  const history = pausedSnapshot?.history ?? consoleState.keyValueHistory;
  const latestEntries = pausedSnapshot?.latestEntries ?? consoleState.keyValueEntries;

  useEffect(() => {
    if (paused) {
      return;
    }

    const previousAvailableKeys = previousAvailableKeysRef.current;
    previousAvailableKeysRef.current = liveAvailableKeys;

    setSelectedKeys((currentSelectedKeys) => {
      const filteredKeys = currentSelectedKeys.filter((key) => liveAvailableKeys.includes(key));

      if (
        previousAvailableKeys.length === 0 &&
        liveAvailableKeys.length > 0 &&
        currentSelectedKeys.length === 0
      ) {
        return liveAvailableKeys;
      }

      const newlyAvailableKeys = liveAvailableKeys.filter(
        (key) => !previousAvailableKeys.includes(key) && !filteredKeys.includes(key),
      );

      return [...filteredKeys, ...newlyAvailableKeys];
    });
  }, [liveAvailableKeys, paused]);

  const toggleSeries = useCallback(
    (key: string) => {
      setSelectedKeys((currentSelectedKeys) => {
        if (currentSelectedKeys.includes(key)) {
          return currentSelectedKeys.filter((item) => item !== key);
        }

        return availableKeys.filter(
          (availableKey) => availableKey === key || currentSelectedKeys.includes(availableKey),
        );
      });
    },
    [availableKeys],
  );

  const selectAll = useCallback(() => {
    setSelectedKeys(availableKeys);
  }, [availableKeys]);

  const clearSelection = useCallback(() => {
    setSelectedKeys([]);
  }, []);

  const togglePause = useCallback(() => {
    if (paused) {
      setPaused(false);
      setPausedSnapshot(null);
      return;
    }

    setPausedSnapshot({
      availableKeys: liveAvailableKeys,
      pausedAt: Date.now(),
      history: cloneHistoryMap(consoleState.keyValueHistory),
      latestEntries: { ...consoleState.keyValueEntries },
    });
    setPaused(true);
  }, [consoleState.keyValueEntries, consoleState.keyValueHistory, liveAvailableKeys, paused]);

  const setRange = useCallback((nextRange: PlotterRangeSettings) => {
    updateRange(nextRange);
    savePlotterRange(nextRange);
  }, []);

  const clearConsole = useCallback(() => {
    consoleActions.clear();
  }, [consoleActions]);

  const value = useMemo<ConsolePlotterContextValue>(
    () => ({
      state: {
        availableKeys,
        history,
        latestEntries,
        paused,
        pausedAt: pausedSnapshot?.pausedAt ?? null,
        selectedKeys,
      },
      actions: {
        clearConsole,
        clearSelection,
        selectAll,
        setRange,
        togglePause,
        toggleSeries,
      },
      meta: {
        durationMs: range.seconds * 1000,
        range,
      },
    }),
    [
      availableKeys,
      history,
      latestEntries,
      paused,
      selectedKeys,
      clearConsole,
      clearSelection,
      selectAll,
      togglePause,
      toggleSeries,
      pausedSnapshot,
      range,
      setRange,
    ],
  );

  return <ConsolePlotterContext.Provider value={value}>{children}</ConsolePlotterContext.Provider>;
}
