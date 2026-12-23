// How each routing service is asked, and how its answer is read. Only points go out.
export type Point = { lat: number; lng: number };
/** Seconds of each part of the road, in order. */
export type Answer = { source: 'traffic' | 'road'; legs: number[] };

const seconds = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 && n < 6 * 3600 ? Math.round(n) : null);

function read(source: Answer['source'], values: unknown[], points: number): Answer | null {
  const legs = values.map(seconds);
  return legs.length === points - 1 && legs.every((s) => s !== null) ? { source, legs: legs as number[] } : null;
}

/** TomTom: the road with the traffic of this moment. Free up to 2,500 questions a day, with a key. */
export const trafficUrl = (points: Point[], key: string) =>
  `https://api.tomtom.com/routing/1/calculateRoute/${points.map((p) => `${p.lat},${p.lng}`).join(':')}/json` +
  `?traffic=true&routeType=fastest&travelMode=car&routeRepresentation=summaryOnly&key=${encodeURIComponent(key)}`;

export function readTraffic(body: any, points: number): Answer | null {
  const legs = body?.routes?.[0]?.legs;
  return Array.isArray(legs) ? read('traffic', legs.map((l: any) => l?.summary?.travelTimeInSeconds), points) : null;
}

/** OSRM on OpenStreetMap Germany's server: the road, as if the streets were empty. No key; one question a second at most. */
export const roadUrl = (points: Point[]) =>
  `https://routing.openstreetmap.de/routed-car/route/v1/driving/${points.map((p) => `${p.lng},${p.lat}`).join(';')}?overview=false`;

export function readRoad(body: any, points: number): Answer | null {
  const legs = body?.code === 'Ok' ? body.routes?.[0]?.legs : null;
  return Array.isArray(legs) ? read('road', legs.map((l: any) => l?.duration), points) : null;
}
