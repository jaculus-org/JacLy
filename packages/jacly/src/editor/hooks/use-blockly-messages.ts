import * as Blockly from 'blockly/core';
import * as cs from 'blockly/msg/cs';
import * as en from 'blockly/msg/en';
import { useEffect, useState } from 'react';

type LoadedMessages = { default: Record<string, string> } | Record<string, string>;
type MessageLoader = () => Promise<LoadedMessages>;

// Blockly's locale UMD wrappers prefer AMD over module exports. Evaluate them
// before Monaco installs define.amd, rather than importing them from an effect.
const LOCALE_LOADERS: Record<string, MessageLoader> = {
  cs: async () => cs,
  en: async () => en,
};

export function preloadBlocklyMessages(): void {
  getLoadedMessageMap(cs);
  getLoadedMessageMap(en);
}

const getLoader = (locale: string): MessageLoader => LOCALE_LOADERS[locale] ?? LOCALE_LOADERS.en;

export async function loadBlocklyMessages(
  locale: string,
  onLoaded: (messages: Record<string, string>, loadedLocale: string) => void,
  options?: {
    getLoader?: (locale: string) => MessageLoader;
    isCurrent?: () => boolean;
    onWarn?: (message: string) => void;
    onError?: (error: unknown) => void;
  },
): Promise<void> {
  const load = options?.getLoader ?? getLoader;
  const isCurrent = options?.isCurrent ?? (() => true);
  const onWarn = options?.onWarn ?? ((message: string) => console.warn(message));
  const onError = options?.onError ?? ((error: unknown) => console.error(error));

  try {
    let messages: Record<string, string>;

    try {
      const loaded = await load(locale)();
      if (!isCurrent()) return;
      messages = getLoadedMessageMap(loaded);
    } catch {
      if (!isCurrent()) return;
      onWarn(`Failed to load Blockly messages for locale "${locale}", falling back to English`);
      messages = getLoadedMessageMap(await load('en')());
    }

    if (!isCurrent()) return;
    onLoaded(messages, locale);
  } catch (error) {
    if (isCurrent()) {
      onError(error);
    }
  }
}

function getLoadedMessageMap(messages: LoadedMessages): Record<string, string> {
  const defaultExport = (messages as { default?: unknown }).default;
  const messageMap =
    typeof defaultExport === 'object' && defaultExport !== null
      ? (defaultExport as Record<string, string>)
      : (messages as Record<string, string>);

  for (const key of ['DELETE_BLOCK', 'DELETE_X_BLOCKS']) {
    if (typeof messageMap[key] !== 'string' || messageMap[key].length === 0) {
      throw new Error(
        `Blockly locale is missing "${key}". Preload Blockly messages before initializing an AMD loader.`,
      );
    }
  }

  return messageMap;
}

// Loads Blockly UI messages for the given locale.
// Tracks the last successfully loaded locale so that a locale change
// immediately returns false (old locale !== new locale) without a
// synchronous setState inside the effect.
export function useBlocklyMessages(locale: string): boolean {
  const [loadedLocale, setLoadedLocale] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    void loadBlocklyMessages(
      locale,
      (messages, loadedLocale) => {
        Object.assign(Blockly.Msg, messages);
        setLoadedLocale(loadedLocale);
      },
      {
        isCurrent: () => active,
        onError: (error) => {
          console.error('Failed to load Blockly messages:', error);
        },
      },
    );

    return () => {
      active = false;
    };
  }, [locale]);

  return loadedLocale === locale;
}
