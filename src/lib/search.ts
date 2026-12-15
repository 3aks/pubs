import type { Pub, Ticks } from './pubs';

export type VisitFilter = 'all' | 'visited' | 'not-visited';

export type PubQuery = {
  text?: string;
  area?: string | null;
  visit?: VisitFilter;
};

const fold = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['’]/g, '');

/** Search by name, address, postcode or area; secret pubs only match once revealed or ticked. */
export function searchPubs(
  pubs: readonly Pub[],
  ticks: Ticks,
  q: PubQuery,
  isKnown: (p: Pub) => boolean = (p) => !p.secret || !!ticks[p.id],
) {
  const words = fold(q.text ?? '').split(/\s+/).filter(Boolean);
  return pubs.filter((p) => {
    if (!isKnown(p)) return false;
    if (q.area && p.area !== q.area) return false;
    if (q.visit === 'visited' && !ticks[p.id]) return false;
    if (q.visit === 'not-visited' && ticks[p.id]) return false;
    if (!words.length) return true;
    const hay = fold(`${p.name} ${p.address} ${p.postcode} ${p.area}`);
    return words.every((w) => hay.includes(w));
  });
}
