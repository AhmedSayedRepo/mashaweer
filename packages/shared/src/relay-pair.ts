import qrcodegen from './qrcodegen';

/** Where Relay is opened in a browser. */
export const RELAY_PORTAL_URL = 'https://relay-ahmed.duckdns.org/operator/';

/**
 * Relay's page that asks "link Mashaweer to your account?". The ticket works once, for ten minutes; what
 * comes before it only says where to spend it. All of it is after the #, so no server is sent it.
 */
export function relayPairLink(portal: string, url: string, publishableKey: string, ticket: string): string {
  const q = [
    ['u', url.replace(/\/+$/, '')],
    ['k', publishableKey],
    ['t', ticket],
  ];
  return `${portal.replace(/#.*$/, '')}#/link-mashaweer?${q.map(([name, value]) => `${name}=${encodeURIComponent(value!)}`).join('&')}`;
}

/** The squares of a QR symbol, row by row: true is dark. Without the white border that it needs around it. */
export function qrModules(text: string): boolean[][] {
  const qr = qrcodegen.QrCode.encodeText(text, qrcodegen.QrCode.Ecc.MEDIUM);
  return Array.from({ length: qr.size }, (_, y) => Array.from({ length: qr.size }, (_, x) => qr.getModule(x, y)));
}
