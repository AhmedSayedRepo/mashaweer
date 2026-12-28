// Paying Mashaweer by transfer: the amount and where to send it, then the screenshot. Used by the courier's
// day fee and the shop's month.
import { formatEgp, tr } from '@mashaweer/shared';
import { useState } from 'react';
import { Linking, Platform, Share, StyleSheet, Text, View } from 'react-native';
import { RECEIPTS } from './Receipt';
import { getSupabase } from './supabase';
import { colors, font, fontSize, radius, shadow, space } from './theme';
import { Body, Button, ErrorText, Grid, Panel } from './ui';

export type FeeScreenshot = { bytes: Uint8Array | ArrayBuffer; type: string };

/** A new payment's id, which also names its screenshot. */
function newId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const n = Math.floor(Math.random() * 16);
    return (c === 'x' ? n : (n & 3) | 8).toString(16);
  });
}

/** Uploads the screenshot to the sender's own folder and returns the payment's id, or null when it did not go up. */
export async function uploadFeeScreenshot(userId: string, photo: FeeScreenshot): Promise<string | null> {
  const id = newId();
  const { error } = await getSupabase()
    .storage.from(RECEIPTS)
    .upload(`fee/${userId}/${id}`, photo.bytes, { contentType: photo.type });
  return error ? null : id;
}

export function PayByTransfer({
  amount,
  number,
  link,
  busy,
  error,
  onPick,
}: {
  amount: number;
  number: string;
  /** The receiver's payment link, when the admin set one. */
  link: string;
  busy: boolean;
  error: string;
  onPick: () => void;
}) {
  const [copied, setCopied] = useState(false);
  function copy() {
    // A browser on a computer has nothing to share to: the number is copied.
    if (Platform.OS !== 'web') return void Share.share({ message: number }).catch(() => {});
    const clipboard = require('expo-clipboard') as typeof import('expo-clipboard');
    clipboard.setStringAsync(number).then(() => setCopied(true), () => {});
  }
  return (
    <View style={{ gap: space[4] }}>
      <Grid min={360}>
      <Panel title={tr('1. حوّل المبلغ')}>
        <Text testID="fee-amount" style={styles.amount}>
          {formatEgp(amount)}
        </Text>
        <Body muted>{tr('محفظة أو إنستا باي على الرقم')}</Body>
        <Text testID="fee-number" selectable style={styles.number}>
          {number}
        </Text>
        <Button variant="secondary" icon="content-copy" title={copied ? tr('اتنسخ') : tr('انسخ الرقم')} onPress={copy} />
        {link ? <Button variant="secondary" icon="open-in-new" title={tr('افتح إنستا باي')} onPress={() => void Linking.openURL(link).catch(() => {})} /> : null}
      </Panel>
      <Panel title={tr('2. ارفع صورة التحويل')}>
        <Body>{tr('سكرين شوت لرسالة النجاح، والمبلغ والوقت ظاهرين فيها.')}</Body>
        <ErrorText>{error}</ErrorText>
        <Button testID="fee-pick" icon="image-outline" title={tr('اختار السكرين شوت')} loading={busy} onPress={onPick} />
      </Panel>
      </Grid>
    </View>
  );
}

const styles = StyleSheet.create({
  amount: { fontFamily: font.heavy, fontSize: fontSize['3xl'] + 4, lineHeight: 46, color: colors.ink, textAlign: 'center', fontVariant: ['tabular-nums'] },
  number: {
    fontFamily: font.bold,
    fontSize: fontSize.xl,
    color: colors.ink,
    textAlign: 'center',
    writingDirection: 'ltr',
    backgroundColor: colors.well,
    borderRadius: radius.md,
    padding: space[3],
    boxShadow: shadow.card,
  },
});
