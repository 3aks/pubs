import type { Ticks } from './pubs';
import { decodeTicks, encodeTicks, QR_PREFIX } from './qr-backup';

/**
 * Friend codes: "F1.<id>.<name>.<ticks code>". The id is random per phone, so a friend who
 * shares again updates their entry instead of adding a second one. Links carry the code
 * after "#", which browsers never send to the server.
 */
export type Friend = { id: string; name: string; ticks: Ticks; updated: string };
export type Me = { id: string; name: string };

const PREFIX = 'F1.';
export const MAX_NAME = 24;

const b64 = (s: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(s)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const unb64 = (s: string) =>
  new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

export function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 10);
}

export const cleanName = (name: string) => name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);

export function encodeFriend(me: Me, ticks: Ticks) {
  return `${PREFIX}${me.id}.${b64(cleanName(me.name) || 'Friend')}.${encodeTicks(ticks)}`;
}

/** The link a friend opens; works from the app's own address on any device. */
export function friendLink(origin: string, base: string, code: string) {
  return `${origin}${base}/friend#${code}`;
}

/** Accepts a bare code, a friend link, or anything ending in "#<code>". */
export function decodeFriend(text: string, pubIds: readonly string[]): Omit<Friend, 'updated'> {
  const bad = new Error('That is not a Cardiff Pubs friend code.');
  const code = decodeURIComponent(text.trim().split('#').pop() ?? '');
  if (!code.startsWith(PREFIX)) throw bad;
  const [id, name, ...rest] = code.slice(PREFIX.length).split('.');
  const ticksCode = rest.join('.');
  if (!id || !name || !ticksCode.startsWith(QR_PREFIX)) throw bad;
  let decoded: string;
  try {
    decoded = cleanName(unb64(name));
  } catch {
    throw bad;
  }
  return { id, name: decoded || 'Friend', ticks: decodeTicks(ticksCode, pubIds) };
}
