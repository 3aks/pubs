import { decodeTicks, encodeTicks, idHash } from '@/lib/qr-backup';
import { PUBS } from '@/lib/pubs';

describe('QR backup', () => {
  const ids = PUBS.map((p) => p.id);

  it('gives every pub its own hash', () => {
    expect(new Set(ids.map(idHash)).size).toBe(ids.length);
  });

  it('round-trips ticks and dates', () => {
    const ticks = { [ids[0]]: '2026-12-15', [ids[5]]: '2025-01-02', [ids[ids.length - 1]]: '2020-01-01' };
    expect(decodeTicks(encodeTicks(ticks), ids)).toEqual(ticks);
  });

  it('fits every pub in one QR code', () => {
    const all = Object.fromEntries(ids.map((id) => [id, '2026-06-01']));
    expect(encodeTicks(all).length).toBeLessThan(1800);
  });

  it('rejects other QR codes', () => {
    expect(() => decodeTicks('https://example.com', ids)).toThrow('not a pub tracker backup');
  });
});
