import { useEffect, useState } from 'react';

const STORAGE_KEY = 'suduq.paraphraseHistory';
const ENABLED_KEY = 'suduq.paraphraseHistoryEnabled';
const MAX_ITEMS = 10;

function readHistory() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function readEnabled() {
  try {
    const raw = window.localStorage.getItem(ENABLED_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function useParaphraseHistory() {
  const [history, setHistory] = useState([]);
  const [enabled, setEnabledState] = useState(true);

  useEffect(() => {
    setHistory(readHistory());
    setEnabledState(readEnabled());
  }, []);

  const addEntry = (entry) => {
    if (!readEnabled()) {
      return;
    }

    const next = [{ id: window.crypto.randomUUID(), timestamp: Date.now(), ...entry }, ...readHistory()].slice(
      0,
      MAX_ITEMS
    );

    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setHistory(next);
  };

  const clearHistory = () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([]));
    setHistory([]);
  };

  const setEnabled = (value) => {
    window.localStorage.setItem(ENABLED_KEY, String(value));
    setEnabledState(value);
  };

  return { history, enabled, addEntry, clearHistory, setEnabled };
}
