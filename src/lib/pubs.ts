import data from '@/data/pubs.json';

export type Pub = {
  id: string;
  slug: string;
  name: string;
  area: string;
  address: string;
  postcode: string;
  lat: number;
  lon: number;
  website: string;
  osmId: string;
  studentsOnly: boolean;
  secret: boolean;
};

/** Pub id -> date ticked (YYYY-MM-DD). */
export type Ticks = Record<string, string>;

export const AREAS: readonly string[] = data.areas;
export const PUBS: readonly Pub[] = data.pubs as Pub[];

const bySlug = new Map(PUBS.map((p) => [p.slug, p]));
const byId = new Map(PUBS.map((p) => [p.id, p]));

export const pubBySlug = (slug: string) => bySlug.get(slug);
export const pubById = (id: string) => byId.get(id);

export function areaSlug(area: string) {
  return area.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

const areaBySlug = new Map(AREAS.map((a) => [areaSlug(a), a]));
export const areaFromSlug = (slug: string) => areaBySlug.get(slug);
