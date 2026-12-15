import type { Pub, Ticks } from './pubs';

export type AreaProgress = {
  area: string;
  visited: number;
  total: number;
  /** Secret pubs in the area not yet ticked. */
  secretsLeft: number;
};

/** Pubs that count in the current mode. Student-only places count only in student mode. */
export function countedPubs(pubs: readonly Pub[], studentMode: boolean) {
  return studentMode ? pubs : pubs.filter((p) => !p.studentsOnly);
}

export function areaProgress(
  areas: readonly string[],
  pubs: readonly Pub[],
  ticks: Ticks,
  studentMode: boolean,
): AreaProgress[] {
  const rows = new Map<string, AreaProgress>(
    areas.map((area) => [area, { area, visited: 0, total: 0, secretsLeft: 0 }]),
  );
  for (const p of countedPubs(pubs, studentMode)) {
    const row = rows.get(p.area);
    if (!row) continue;
    row.total += 1;
    if (ticks[p.id]) row.visited += 1;
    else if (p.secret) row.secretsLeft += 1;
  }
  return [...rows.values()];
}

export function cityProgress(rows: readonly AreaProgress[]) {
  return rows.reduce(
    (acc, r) => ({ visited: acc.visited + r.visited, total: acc.total + r.total }),
    { visited: 0, total: 0 },
  );
}

/** 0..1, safe for empty areas. */
export const fraction = (visited: number, total: number) => (total === 0 ? 0 : visited / total);
