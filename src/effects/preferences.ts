import { useSyncExternalStore } from 'react';
import { create } from 'zustand';

const storageKey = 'warlord-chess.visual-effects';
const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const subscribe = (update: () => void) => {
  reduced?.addEventListener('change', update);
  return () => reduced?.removeEventListener('change', update);
};

function readPreference() {
  try { return localStorage.getItem(storageKey) !== 'off'; }
  catch { return true; }
}

const useEnabled = create(() => readPreference());

export function useEffects() {
  const disabledBySystem = useSyncExternalStore(subscribe, () => !!reduced?.matches);
  const enabled = useEnabled();
  return { active: enabled && !disabledBySystem, disabledBySystem };
}

export function toggleEffects() {
  const enabled = !useEnabled.getState();
  useEnabled.setState(enabled);
  try { localStorage.setItem(storageKey, enabled ? 'on' : 'off'); }
  catch { /* Keep the preference for this session. */ }
}
