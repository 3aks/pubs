import { makeBackup, mergeTicks, readBackup, today } from '../backup';
import { coarsePosition, distanceMetres, isWithin, REVEAL_METRES } from '../geo';
import { areaProgress, cityProgress, fraction } from '../progress';
import { AREAS, PUBS, areaFromSlug, areaSlug, pubBySlug, type Pub } from '../pubs';
import { searchPubs } from '../search';

const pub = (over: Partial<Pub>): Pub => ({
  id: 'p1', slug: 'p1', name: 'The Test', area: 'Roath', address: '1 Road', postcode: 'CF24 1AA',
  lat: 51.49, lon: -3.16, website: '', osmId: '', studentsOnly: false, secret: false, ...over,
});

describe('bundled data', () => {
  it('has 29 areas and every pub sits in one', () => {
    expect(AREAS).toHaveLength(29);
    for (const p of PUBS) expect(AREAS).toContain(p.area);
  });
  it('has unique ids and slugs', () => {
    expect(new Set(PUBS.map((p) => p.id)).size).toBe(PUBS.length);
    expect(new Set(PUBS.map((p) => p.slug)).size).toBe(PUBS.length);
    expect(pubBySlug(PUBS[0].slug)).toBe(PUBS[0]);
  });
  it('round-trips area slugs', () => {
    for (const a of AREAS) expect(areaFromSlug(areaSlug(a))).toBe(a);
    expect(areaSlug('Whitchurch & Tongwynlais')).toBe('whitchurch-and-tongwynlais');
  });
  it('places every pub inside the Cardiff box', () => {
    for (const p of PUBS) {
      expect(p.lat).toBeGreaterThan(51.37);
      expect(p.lat).toBeLessThan(51.58);
      expect(p.lon).toBeGreaterThan(-3.35);
      expect(p.lon).toBeLessThan(-3.05);
    }
  });
});

describe('progress', () => {
  const pubs = [
    pub({ id: 'a' }),
    pub({ id: 'b' }),
    pub({ id: 'u', studentsOnly: true }),
    pub({ id: 's', secret: true }),
    pub({ id: 'c', area: 'Canton' }),
  ];
  it('leaves student-only places out unless student mode is on', () => {
    const off = areaProgress(['Roath', 'Canton'], pubs, { a: '2026-12-01' }, false);
    expect(off[0]).toEqual({ area: 'Roath', visited: 1, total: 3, secretsLeft: 1 });
    const on = areaProgress(['Roath', 'Canton'], pubs, { a: '2026-12-01', u: '2026-12-02' }, true);
    expect(on[0]).toEqual({ area: 'Roath', visited: 2, total: 4, secretsLeft: 1 });
  });
  it('keeps a tick on a hidden student place without counting it', () => {
    const rows = areaProgress(['Roath'], pubs, { u: '2026-12-02' }, false);
    expect(rows[0].visited).toBe(0);
  });
  it('counts a ticked secret as found', () => {
    const rows = areaProgress(['Roath'], pubs, { s: '2026-12-02' }, false);
    expect(rows[0].secretsLeft).toBe(0);
  });
  it('sums the city and handles empty areas', () => {
    const rows = areaProgress(['Roath', 'Canton', 'Penylan'], pubs, { c: '2026-12-01' }, false);
    expect(cityProgress(rows)).toEqual({ visited: 1, total: 4 });
    expect(rows[2].total).toBe(0);
    expect(fraction(0, 0)).toBe(0);
  });
});

describe('geo', () => {
  const castle = { lat: 51.4822, lon: -3.1812 };
  it('measures short distances', () => {
    const d = distanceMetres(castle, { lat: 51.4822 + 0.001, lon: -3.1812 });
    expect(d).toBeGreaterThan(105);
    expect(d).toBeLessThan(118);
  });
  it('reveals within 150 m only', () => {
    expect(isWithin(castle, { lat: 51.4831, lon: -3.1812 }, REVEAL_METRES)).toBe(true);
    expect(isWithin(castle, { lat: 51.4840, lon: -3.1812 }, REVEAL_METRES)).toBe(false);
  });
  it('gives a coarse position that hides the exact spot but stays near', () => {
    const c = coarsePosition(castle);
    expect(c).not.toEqual(castle);
    expect(distanceMetres(c, castle)).toBeLessThan(400);
    expect(coarsePosition({ lat: 51.48201, lon: -3.18121 })).toEqual(c);
  });
});

describe('search', () => {
  const pubs = [
    pub({ id: 'a', name: "Kitty's Café", area: 'City Centre' }),
    pub({ id: 'b', name: 'Royal Oak', postcode: 'CF24 1QJ' }),
    pub({ id: 's', name: 'Hidden One', secret: true }),
  ];
  it('ignores accents, apostrophes and case', () => {
    expect(searchPubs(pubs, {}, { text: 'kittys cafe' }).map((p) => p.id)).toEqual(['a']);
  });
  it('matches postcode and filters by area and visit', () => {
    expect(searchPubs(pubs, {}, { text: 'cf24 1qj' }).map((p) => p.id)).toEqual(['b']);
    expect(searchPubs(pubs, {}, { area: 'City Centre' }).map((p) => p.id)).toEqual(['a']);
    expect(searchPubs(pubs, { b: '2026-01-01' }, { visit: 'visited' }).map((p) => p.id)).toEqual(['b']);
    expect(searchPubs(pubs, { b: '2026-01-01' }, { visit: 'not-visited' }).map((p) => p.id)).toEqual(['a']);
  });
  it('keeps secret pubs out until found', () => {
    expect(searchPubs(pubs, {}, { text: 'hidden' })).toHaveLength(0);
    expect(searchPubs(pubs, { s: '2026-01-01' }, { text: 'hidden' })).toHaveLength(1);
  });
});

describe('backup', () => {
  it('round-trips and drops bad entries', () => {
    const b = makeBackup({ a: '2026-12-01' }, { studentMode: true }, new Date('2026-12-15T10:00:00Z'));
    const text = JSON.stringify({ ...b, ticks: { ...b.ticks, bad: 'yesterday' } });
    const back = readBackup(text);
    expect(back.ticks).toEqual({ a: '2026-12-01' });
    expect(back.settings.studentMode).toBe(true);
  });
  it('rejects other files', () => {
    expect(() => readBackup('nope')).toThrow('not a pub tracker backup');
    expect(() => readBackup('{"app":"other"}')).toThrow('not a pub tracker backup');
  });
  it('merges keeping every tick and the earlier date', () => {
    expect(mergeTicks({ a: '2026-05-01', b: '2026-01-01' }, { a: '2026-03-01', c: '2026-02-02' })).toEqual({
      a: '2026-03-01', b: '2026-01-01', c: '2026-02-02',
    });
  });
  it('formats local dates', () => {
    expect(today(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});
