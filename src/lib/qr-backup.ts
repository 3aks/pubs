import type { Ticks } from './pubs';

/**
 * Packs ticks small enough for one QR code: "CP1." + base64url of 5 bytes per pub
 * (a 3-byte hash of the pub id, then the visit day as days since 2020-01-01).
 * Hashes keep old codes working when pubs are added or reordered.
 */
export const QR_PREFIX = 'CP1.';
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

export function encodeTicks(ticks: Ticks): string {
  const entries = Object.entries(ticks);
  const bytes = new Uint8Array(entries.length * 5);
  entries.forEach(([id, date], i) => {
    const h = idHash(id);
    const day = Math.max(0, Math.min(0xffff, Math.round((Date.parse(`${date}T00:00:00Z`) - EPOCH) / DAY)));
    bytes.set([h >> 16, (h >> 8) & 0xff, h & 0xff, day >> 8, day & 0xff], i * 5);
  });
  return QR_PREFIX + toBase64Url(bytes);
}

/** Turns a scanned code back into ticks for the pubs we know. Throws on anything else. */
export function decodeTicks(text: string, pubIds: readonly string[]): Ticks {
  if (!text.startsWith(QR_PREFIX)) throw new Error('That QR code is not a pub tracker backup.');
  let bytes: Uint8Array;
  try {
    bytes = fromBase64Url(text.slice(QR_PREFIX.length));
  } catch {
    throw new Error('That QR code is not a pub tracker backup.');
  }
  const byHash = new Map(pubIds.map((id) => [idHash(id), id]));
  const ticks: Ticks = {};
  for (let i = 0; i + 5 <= bytes.length; i += 5) {
    const id = byHash.get((bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2]);
    if (!id) continue;
    const day = (bytes[i + 3] << 8) | bytes[i + 4];
    ticks[id] = new Date(EPOCH + day * DAY).toISOString().slice(0, 10);
  }
  return ticks;
}
