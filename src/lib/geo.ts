export type LatLon = { lat: number; lon: number };

/** Secret pubs reveal when you are this close. */
export const REVEAL_METRES = 150;

const R = 6371000;
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in metres (haversine). */
export function distanceMetres(a: LatLon, b: LatLon) {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function isWithin(a: LatLon, b: LatLon, metres: number) {
  return distanceMetres(a, b) <= metres;
}

/**
 * A rough position for an unrevealed secret pub: snapped to a ~550 m grid cell centre,
 * so the "?" pin shows the neighbourhood without giving the door away.
 */
export function coarsePosition({ lat, lon }: LatLon): LatLon {
  const step = 0.005;
  const snap = (v: number) => Math.floor(v / step) * step + step / 2;
  return { lat: snap(lat), lon: snap(lon) };
}

export function formatDistance(m: number) {
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`;
}
