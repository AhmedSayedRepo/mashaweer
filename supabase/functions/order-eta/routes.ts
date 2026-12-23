// How each routing service is asked, and how its answer is read. Only points go out.
export type Point = { lat: number; lng: number };
/** Seconds of each part of the road, in order. */
export type Answer = { source: 'traffic' | 'road'; legs: number[] };

/** Metres in a straight line. */
function straight(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  return 6_371_000 * Math.hypot(x, (b.lat - a.lat) * rad);
}

/**
 * A long way around is real here: Hadayek El Ahram has few crossings, and TomTom, OpenStreetMap and
 * Google agree on 7 km for places under 2 km apart. But next to the door, a position on the wrong side
 * of a wide road would send the courier back to the last crossing. There, the straight line knows better.
 */
const believable = (metres: number, a: Point, b: Point) => straight(a, b) > 300 || metres <= 3 * straight(a, b) + 500;

function read(source: Answer['source'], legs: { s: unknown; m: unknown }[], points: Point[]): Answer | null {
  if (legs.length !== points.length - 1) return null;
  const good = legs.every(
    ({ s, m }, i) => typeof s === 'number' && s >= 0 && s < 6 * 3600 && typeof m === 'number' && believable(m, points[i]!, points[i + 1]!),
  );
  return good ? { source, legs: legs.map((l) => Math.round(l.s as number)) } : null;
}

/** TomTom: the road with the traffic of this moment. Free up to 2,500 questions a day, with a key. */
export const trafficUrl = (points: Point[], key: string) =>
  `https://api.tomtom.com/routing/1/calculateRoute/${points.map((p) => `${p.lat},${p.lng}`).join(':')}/json` +
  `?traffic=true&routeType=fastest&travelMode=car&routeRepresentation=summaryOnly&key=${encodeURIComponent(key)}`;

export function readTraffic(body: any, points: Point[]): Answer | null {
  const legs = body?.routes?.[0]?.legs;
  return Array.isArray(legs) ? read('traffic', legs.map((l: any) => ({ s: l?.summary?.travelTimeInSeconds, m: l?.summary?.lengthInMeters })), points) : null;
}

/** OSRM on OpenStreetMap Germany's server: the road, as if the streets were empty. No key; one question a second at most. */
export const roadUrl = (points: Point[]) =>
  `https://routing.openstreetmap.de/routed-car/route/v1/driving/${points.map((p) => `${p.lng},${p.lat}`).join(';')}?overview=false`;

export function readRoad(body: any, points: Point[]): Answer | null {
  const legs = body?.code === 'Ok' ? body.routes?.[0]?.legs : null;
  return Array.isArray(legs) ? read('road', legs.map((l: any) => ({ s: l?.duration, m: l?.distance })), points) : null;
}
