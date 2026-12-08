/** Distance in kilometres between two [lng, lat] points, rounded to 100 metres. */
export function haversineDistanceKm(a: number[], b: number[]): number {
  const toRad = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLng / 2) ** 2;
  return Math.round(6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h))) * 10) / 10;
}

/** About one kilometre: enough to judge the distance, not enough to find the house. */
export const roughPosition = (coordinates: number[]): number[] => coordinates.map((v) => Math.round(v * 100) / 100);
