import type { KeyValueHistoryMap } from './key-value-types.js';

export function cloneHistoryMap(history: KeyValueHistoryMap): KeyValueHistoryMap {
  return Object.fromEntries(Object.entries(history).map(([key, points]) => [key, [...points]]));
}
