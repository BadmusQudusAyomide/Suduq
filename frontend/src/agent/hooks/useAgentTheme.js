import { useEffect, useState } from 'react';

const STORAGE_KEY = 'sq.theme';

function resolveSystemTheme() {
  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export function useAgentTheme() {
  const [preference, setPreference] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) || 'dark';
    } catch {
      return 'dark';
    }
  });

  const resolved = preference === 'system' ? resolveSystemTheme() : preference;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, preference);
    } catch {
      // Private browsing or storage disabled — theme just won't persist.
    }
  }, [preference]);

  useEffect(() => {
    if (preference !== 'system') return undefined;
    const media = window.matchMedia('(prefers-color-scheme: light)');
    const handler = () => setPreference('system'); // trigger a re-render / recompute
    media.addEventListener?.('change', handler);
    return () => media.removeEventListener?.('change', handler);
  }, [preference]);

  return { preference, resolved, setPreference };
}
