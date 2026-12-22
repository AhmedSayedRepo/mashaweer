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
