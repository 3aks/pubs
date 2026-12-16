import type { Ticks } from './pubs';

/**
 * Packs ticks small enough for one QR code that phones read easily:
 * "CP2." + base64url of [date count, dates as 2-byte days since 2020-01-01,
 * then per pub a 3-byte hash of its id and a 1-byte index into the dates].
 * Hashes keep old codes working when pubs are added or reordered.
 */
export const QR_PREFIX = 'CP2.';
const EPOCH = Date.UTC(2020, 0, 1);
const DAY = 86_400_000;

export function idHash(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h & 0xffffff;
}

function toBase64Url(bytes: Uint8Array) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string) {
  const s = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

const dayOf = (date: string) =>
  Math.max(0, Math.min(0xffff, Math.round((Date.parse(`${date}T00:00:00Z`) - EPOCH) / DAY)));

export function encodeTicks(ticks: Ticks): string {
  const entries = Object.entries(ticks);
  let days = [...new Set(entries.map(([, d]) => dayOf(d)))].sort((x, y) => x - y);
  // More than 255 different days (unlikely): round each visit to its week.
  const coarse = days.length > 255;
  if (coarse) days = [...new Set(entries.map(([, d]) => dayOf(d) - (dayOf(d) % 7)))].sort((x, y) => x - y);
  const index = new Map(days.map((d, i) => [d, i]));
  const bytes = new Uint8Array(1 + days.length * 2 + entries.length * 4);
  bytes[0] = days.length;
  days.forEach((d, i) => bytes.set([d >> 8, d & 0xff], 1 + i * 2));
  let o = 1 + days.length * 2;
  for (const [id, date] of entries) {
    const h = idHash(id);
    const d = dayOf(date);
    bytes.set([h >> 16, (h >> 8) & 0xff, h & 0xff, index.get(coarse ? d - (d % 7) : d)!], o);
    o += 4;
  }
  return QR_PREFIX + toBase64Url(bytes);
}

/** Turns a scanned code back into ticks for the pubs we know. Throws on anything else. */
export function decodeTicks(text: string, pubIds: readonly string[]): Ticks {
  const bad = new Error('That QR code is not a pub tracker backup.');
  if (!text.startsWith(QR_PREFIX)) throw bad;
  let bytes: Uint8Array;
  try {
    bytes = fromBase64Url(text.slice(QR_PREFIX.length));
  } catch {
    throw bad;
  }
  const n = bytes[0] ?? 0;
  const days = Array.from({ length: n }, (_, i) => (bytes[1 + i * 2] << 8) | bytes[2 + i * 2]);
  const byHash = new Map(pubIds.map((id) => [idHash(id), id]));
  const ticks: Ticks = {};
  for (let i = 1 + n * 2; i + 4 <= bytes.length; i += 4) {
    const id = byHash.get((bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2]);
    const day = days[bytes[i + 3]];
    if (id && day !== undefined) ticks[id] = new Date(EPOCH + day * DAY).toISOString().slice(0, 10);
  }
  return ticks;
}
