import { Body, Button, Panel, logError } from '@mashaweer/mobile';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';
import { tr } from '@mashaweer/shared';

const KEY = 'mashaweer-battery-help-done';

/**
 * Many Android phones close background apps to save power, and the courier disappears from the
 * map. Android has no way to tell which phones do it, so this shows until the courier says it is done.
 */
export function BatteryHelp() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'android') AsyncStorage.getItem(KEY).then((done) => setShow(!done), () => {});
  }, []);
  if (!show) return null;

  function openSettings() {
    Linking.sendIntent('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS').catch((e) => {
      logError('error.open_battery', e, undefined, 'warn');
      Linking.openSettings();
    });
  }

  return (
    <Panel title={tr('شغّل مشاوير والشاشة مقفولة')}>
      <Body muted>{tr('توفير البطارية في الموبايل ممكن يقفل التطبيق وإنت في مشوار، فالمحل والإدارة ما يشوفوش مكانك. افتح الإعدادات، اختار «كل التطبيقات»، وبعدين مشاوير، وخليه «من غير تحسين».')}</Body>
      <Body muted>{tr('لو موبايلك شاومي أو أوبو أو ريلمي أو فيفو: افتح إعدادات التطبيق وشغّل كمان «التشغيل التلقائي».')}</Body>
      <Button testID="battery-settings" variant="secondary" title={tr('افتح إعدادات البطارية')} onPress={openSettings} />
      <Button
        testID="battery-done"
        variant="quiet"
        title={tr('عملتها خلاص')}
        onPress={() => {
          setShow(false);
          AsyncStorage.setItem(KEY, '1').catch(() => {});
        }}
      />
    </Panel>
  );
}
