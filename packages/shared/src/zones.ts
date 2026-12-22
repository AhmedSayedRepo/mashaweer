import type { Json } from './database.types';

/** [latitude, longitude], the way Leaflet takes it. GeoJSON is the other way round. */
export type Point = [number, number];

export function pointsToBoundary(points: Point[]) {
  if (points.length < 3) return null;
  const ring = [...points, points[0]!].map(([lat, lng]) => [lng, lat]);
  return { type: 'Polygon', coordinates: [ring] };
}

/** The corners of a saved zone (a MultiPolygon with one part). */
export function boundaryPoints(boundary: Json | undefined): Point[] {
  const ring = (boundary as { coordinates?: number[][][][] } | null)?.coordinates?.[0]?.[0] ?? [];
  return ring.slice(0, -1).map(([lng, lat]) => [lat!, lng!]);
}
