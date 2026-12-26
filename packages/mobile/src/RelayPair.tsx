import { qrModules, RELAY_PORTAL_URL, relayPairLink, tr } from '@mashaweer/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { I18nManager, Linking, Platform, useWindowDimensions, View } from 'react-native';
import { useHoldUpdate } from './updates';

const TICKET_MS = 10 * 60_000;

/** A QR code drawn with plain views, black on white in any theme so that cameras read it. */
export function QrCode({ value, label }: { value: string; label: string }) {
  const rows = useMemo(() => qrModules(value), [value]);
  // As big as a narrow phone allows, so that another camera reads it from the screen.
  const width = Math.min(288, useWindowDimensions().width - 80);
  // Four squares of white all around, as the symbol needs.
  const cell = Math.max(2, Math.floor(width / (rows.length + 8)));
  // A mirrored code is not read, and an Arabic layout lays a row out from the right.
  const rtl = Platform.OS === 'web' ? globalThis.document?.documentElement.dir === 'rtl' : I18nManager.isRTL;
  return (
    <View testID="relay-qr" accessible accessibilityLabel={label} style={{ alignSelf: 'center', backgroundColor: '#ffffff', padding: cell * 4 }}>
      {rows.map((row, y) => (
        <View key={y} style={{ flexDirection: rtl ? 'row-reverse' : 'row', height: cell }}>
          {runs(row).map(([dark, length], i) => (
            <View key={i} style={{ width: cell * length, height: cell, backgroundColor: dark ? '#000000' : '#ffffff' }} />
          ))}
        </View>
      ))}
    </View>
  );
}

/** Neighbouring squares of one colour, drawn as one. */
function runs(row: boolean[]) {
  const out: [boolean, number][] = [];
  for (const dark of row) {
    const last = out[out.length - 1];
    if (last && last[0] === dark) last[1] += 1;
    else out.push([dark, 1]);
  }
  return out;
}

type Ticket = { ticket: string } | { error: string };

/**
 * Linking Relay with no code to copy. `open` goes to Relay's page on this phone; `show` draws the same
 * address as a QR code for the device where Relay is. Either way a ticket that works once is made.
 * `linkedAt` is when the link that stands was made: a new one means the person agreed in Relay.
 */
export function useRelayPairing(make: () => Promise<Ticket>, linkedAt: string | undefined, refresh: () => void) {
  const [qr, setQr] = useState<{ link: string; before: string | undefined; until: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const shown = qr && linkedAt === qr.before ? qr.link : null;
  // The code on screen would be lost to a restart.
  useHoldUpdate(shown !== null);
  const again = useRef(refresh);
  useEffect(() => {
    again.current = refresh;
  });

  useEffect(() => {
    if (!shown || !qr) return;
    const poll = setInterval(() => {
      if (Date.now() > qr.until) setQr(null);
      else again.current();
    }, 4000);
    return () => clearInterval(poll);
  }, [shown, qr]);

  const address = useCallback(async () => {
    setBusy(true);
    setError('');
    const made = await make();
    setBusy(false);
    if ('error' in made) {
      setError(made.error);
      return null;
    }
    const portal = process.env.EXPO_PUBLIC_RELAY_PORTAL_URL || RELAY_PORTAL_URL;
    return relayPairLink(portal, process.env.EXPO_PUBLIC_SUPABASE_URL!, process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!, made.ticket);
  }, [make]);

  return {
    busy,
    error,
    /** The address to draw, while it can still be used. */
    qr: shown,
    async open() {
      const link = await address();
      if (!link) return;
      setQr(null);
      await Linking.openURL(link).catch(() => setError(tr('المتصفح ما فتحش. جرّب «اعرض QR».')));
    },
    async show() {
      const link = await address();
      if (link) setQr({ link, before: linkedAt, until: Date.now() + TICKET_MS });
    },
    hide: () => setQr(null),
  };
}
