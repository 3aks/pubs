import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { mergeTicks, today, type Backup, type Settings } from '@/lib/backup';
import type { Ticks } from '@/lib/pubs';
import { load, requestPersistence, save } from '@/lib/storage';

type Tracker = {
  loaded: boolean;
  ticks: Ticks;
  settings: Settings;
  lastBackup: string | null;
  toggleTick: (pubId: string) => void;
  setStudentMode: (on: boolean) => void;
  restore: (backup: Backup) => void;
  markBackedUp: () => void;
};

const TrackerContext = createContext<Tracker | null>(null);

const KEYS = { ticks: 'ticks', settings: 'settings', lastBackup: 'lastBackup' } as const;

export function TrackerProvider({ children }: { children: ReactNode }) {
  const [loaded, setLoaded] = useState(false);
  const [ticks, setTicks] = useState<Ticks>({});
  const [settings, setSettings] = useState<Settings>({ studentMode: false });
  const [lastBackup, setLastBackup] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    Promise.all([
      load<Ticks>(KEYS.ticks),
      load<Settings>(KEYS.settings),
      load<string>(KEYS.lastBackup),
    ])
      .then(([t, s, b]) => {
        if (!alive) return;
        if (t) setTicks(t);
        if (s) setSettings(s);
        if (b) setLastBackup(b);
      })
      .finally(() => alive && setLoaded(true));
    return () => {
      alive = false;
    };
  }, []);

  const toggleTick = useCallback((pubId: string) => {
    setTicks((prev) => {
      const next = { ...prev };
      if (next[pubId]) delete next[pubId];
      else next[pubId] = today();
      save(KEYS.ticks, next);
      if (Object.keys(next).length === 1) requestPersistence();
      return next;
    });
  }, []);

  const setStudentMode = useCallback((on: boolean) => {
    setSettings((prev) => {
      const next = { ...prev, studentMode: on };
      save(KEYS.settings, next);
      return next;
    });
  }, []);

  const restore = useCallback((backup: Backup) => {
    setTicks((prev) => {
      const next = mergeTicks(prev, backup.ticks);
      save(KEYS.ticks, next);
      return next;
    });
  }, []);

  const markBackedUp = useCallback(() => {
    const now = new Date().toISOString();
    setLastBackup(now);
    save(KEYS.lastBackup, now);
  }, []);

  const value = useMemo(
    () => ({ loaded, ticks, settings, lastBackup, toggleTick, setStudentMode, restore, markBackedUp }),
    [loaded, ticks, settings, lastBackup, toggleTick, setStudentMode, restore, markBackedUp],
  );
  return <TrackerContext value={value}>{children}</TrackerContext>;
}

export function useTracker() {
  const t = use(TrackerContext);
  if (!t) throw new Error('useTracker must be inside TrackerProvider');
  return t;
}
