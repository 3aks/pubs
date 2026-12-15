import type { Ticks } from './pubs';

export type Settings = { studentMode: boolean };

export type Backup = {
  app: 'cardiff-pubs';
  version: 1;
  savedAt: string;
  ticks: Ticks;
  settings: Settings;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function makeBackup(ticks: Ticks, settings: Settings, now = new Date()): Backup {
  return { app: 'cardiff-pubs', version: 1, savedAt: now.toISOString(), ticks, settings };
}

/** Parses a backup file. Throws with a readable message when it is not one of ours. */
export function readBackup(text: string): Backup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('That file is not a pub tracker backup.');
  }
  const b = raw as Partial<Backup>;
  if (b?.app !== 'cardiff-pubs' || b.version !== 1 || typeof b.ticks !== 'object' || !b.ticks) {
    throw new Error('That file is not a pub tracker backup.');
  }
  const ticks: Ticks = {};
  for (const [id, date] of Object.entries(b.ticks)) {
    if (typeof id === 'string' && typeof date === 'string' && DATE.test(date)) ticks[id] = date;
  }
  return {
    app: 'cardiff-pubs',
    version: 1,
    savedAt: typeof b.savedAt === 'string' ? b.savedAt : '',
    ticks,
    settings: { studentMode: !!b.settings?.studentMode },
  };
}

/** Restoring merges: a pub ticked on either side stays ticked, keeping the earlier date. */
export function mergeTicks(a: Ticks, b: Ticks): Ticks {
  const out: Ticks = { ...a };
  for (const [id, date] of Object.entries(b)) {
    if (!out[id] || date < out[id]) out[id] = date;
  }
  return out;
}

export function today(now = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}
