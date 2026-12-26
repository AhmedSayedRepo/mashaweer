import { Body, Button, Panel } from '@mashaweer/mobile';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { orderAlert } from '../../modules/order-alert';
import { tr } from '@mashaweer/shared';

/** Android keeps both of these off until the courier allows them by hand. Shows until both are. */
export function AlertHelp() {
  const [allowed, setAllowed] = useState(() => orderAlert?.permissions() ?? null);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setAllowed(orderAlert?.permissions() ?? null));
    return () => sub.remove();
  }, []);
  if (!allowed || (allowed.fullScreen && allowed.overlay)) return null;
  return (
    <Panel title={tr('خلي الأوردر الجديد يملى الشاشة')}>
      <Body muted>{tr('عشان الأوردر يظهر على الشاشة كلها، حتى وإنت فاتح تطبيق تاني أو الموبايل مقفول، محتاجين إذنك:')}</Body>
      {allowed.overlay ? null : (
        <Button testID="allow-overlay" variant="secondary" title={tr('اسمح بالظهور فوق التطبيقات')} onPress={() => orderAlert?.openOverlaySettings()} />
      )}
      {allowed.fullScreen ? null : (
        <Button testID="allow-full-screen" variant="secondary" title={tr('اسمح بإشعارات ملء الشاشة')} onPress={() => orderAlert?.openFullScreenSettings()} />
      )}
      <Body muted>{tr('لو الاختيار مقفول: افتح «معلومات التطبيق» لمشاوير، دوس على النقط الثلاثة فوق، واختار «السماح بالإعدادات المقيدة».')}</Body>
    </Panel>
  );
}
