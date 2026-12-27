import { useLayoutEffect, useSyncExternalStore } from 'react';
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

const sizeKey = 'warlord-chess.ui-size';
export const uiSizes = { compact: '紧凑', auto: '自动', large: '大号' };
type UiSize = keyof typeof uiSizes;

const useSize = create<UiSize>(() => {
  try {
    const saved = localStorage.getItem(sizeKey);
    if (saved === 'compact' || saved === 'large') return saved;
  } catch { /* Storage may be unavailable. */ }
  return 'auto';
});

export function useUiSize() {
  const size = useSize();
  useLayoutEffect(() => {
    document.documentElement.dataset.uiSize = size;
  }, [size]);
  return size;
}

export function setUiSize(size: UiSize) {
  useSize.setState(size);
  try { localStorage.setItem(sizeKey, size); }
  catch { /* Keep the preference for this session. */ }
}
