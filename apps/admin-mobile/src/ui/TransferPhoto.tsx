import { RECEIPTS, Receipt, colors, getSupabase, logged, radius, shadow } from '@mashaweer/mobile';
import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { tr } from '@mashaweer/shared';

/** The screenshot of a transfer as a small picture; a press opens it on the whole screen. */
export function TransferPhoto({ file }: { file: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void getSupabase()
      .storage.from(RECEIPTS)
      .createSignedUrl(file, 600)
      .then(({ data }) => {
        if (live && data) setUrl(data.signedUrl);
      });
    return () => {
      live = false;
    };
  }, [file]);
  return (
    <Receipt orderId="" file={file} title={tr('صورة التحويل')}>
      {(open) => (
        <Pressable testID="transfer-photo" accessibilityRole="button" accessibilityLabel={tr('افتح صورة التحويل')} onPress={logged('صورة التحويل', open)} style={styles.frame}>
          {url ? <Image source={{ uri: url }} resizeMode="cover" style={StyleSheet.absoluteFill} /> : <View />}
        </Pressable>
      )}
    </Receipt>
  );
}

const styles = StyleSheet.create({
  frame: { width: 88, height: 120, borderRadius: radius.md, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.well, overflow: 'hidden', boxShadow: shadow.card },
});
