/**
 * The street map under every map we show: the dashboard, the customer's tracking page and the three
 * apps. To move to another map company, change this and nothing else.
 *
 * tile.openstreetmap.org is run by volunteers: no guarantee that it stays up, and a business can be cut
 * off at any time (https://operations.osmfoundation.org/policies/tiles/). Fine for testing; before the
 * launch put the address of a paid company here. Its rules, which the callers follow: the credit stays
 * visible on the map, websites send their address (Referer), and apps send their own name (User-Agent)
 * and no Referer.
 */
export const MAP_TILES = {
  url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  options: {
    maxZoom: 19,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  },
} as const;

/** Hadayek El Ahram, where Mashaweer starts. */
export const MAP_HOME = { lat: 29.976, lng: 31.085 } as const;

/**
 * The courier's motorcycle seen from above, nose up, with the rider and the delivery box. Our own drawing.
 * The body takes the colour of the text around it (currentColor), so each map paints it its own way.
 */
export const RIDER_SVG =
  '<svg viewBox="0 0 32 48" width="32" height="48" fill="none" aria-hidden="true" style="display:block;overflow:visible">' +
  '<g stroke="#fff" stroke-width="2.5" stroke-linejoin="round" style="paint-order:stroke">' +
  '<rect x="13" y="1" width="6" height="12" rx="3" fill="#10232B"/>' +
  '<rect x="13" y="36" width="6" height="11" rx="3" fill="#10232B"/>' +
  '<rect x="4" y="13" width="24" height="3.4" rx="1.7" fill="#10232B"/>' +
  '<path d="M16 6.5c3.2 0 5 2 5.4 5L22 19H10l.6-7.5c.4-3 2.2-5 5.4-5z" fill="currentColor"/>' +
  '<path d="M11 18h10l-1 14h-8z" fill="currentColor"/>' +
  '</g>' +
  '<path d="M10 24L6.8 15.5M22 24l3.2-8.5" stroke="#10232B" stroke-width="3.2" stroke-linecap="round"/>' +
  '<ellipse cx="16" cy="25" rx="8.5" ry="5" fill="#10232B" stroke="#fff" stroke-width="1.2"/>' +
  '<circle cx="16" cy="21" r="5.2" fill="#fff" stroke="#10232B" stroke-width="1.2"/>' +
  '<path d="M12.9 18.8q3.1-2.6 6.2 0" stroke="#10232B" stroke-width="1.8" stroke-linecap="round"/>' +
  '<rect x="8" y="29" width="16" height="12.5" rx="3" fill="currentColor" stroke="#fff" stroke-width="1.8"/>' +
  '<path d="M11.5 35.2h9" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>' +
  '</svg>';

/** Where the courier was when last turned, and where the motorcycle faces: degrees clockwise from north. */
export type Heading = { lat: number; lng: number; deg: number };

/**
 * Turns the motorcycle towards where the courier went. A move of less than 8 metres is the phone's
 * position wandering, so it keeps facing as before (and returns the same object). The angle runs on past
 * 360 so that a turn always goes the short way round. Self-contained: the tracking page copies its source.
 */
export function turnTo(last: Heading | undefined, lat: number, lng: number): Heading {
  if (!last) return { lat, lng, deg: 0 };
  const east = (lng - last.lng) * Math.cos((lat * Math.PI) / 180);
  const north = lat - last.lat;
  if (Math.hypot(east, north) * 111320 < 8) return last;
  const to = (Math.atan2(east, north) * 180) / Math.PI;
  return { lat, lng, deg: last.deg + ((((to - last.deg) % 360) + 540) % 360) - 180 };
}
