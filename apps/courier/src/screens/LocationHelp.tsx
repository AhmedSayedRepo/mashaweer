import { Body, Button, Panel } from '@mashaweer/mobile';

/** Shown on shift until the location is allowed all the time. `denied`: it is not allowed at all. */
export function LocationHelp({ denied, onAllow }: { denied: boolean; onAllow: () => void }) {
  return (
    <Panel title={denied ? 'الموقع مقفول' : 'مكانك بيقف لما تقفل الشاشة'}>
      <Body muted>
        {denied
          ? 'من غير إذن الموقع مش هنعرف نوصّلك الأوردرات القريبة، والمحل والإدارة مش هيقدروا يتابعوك.'
          : 'إذن الموقع دلوقتي «أثناء استخدام التطبيق» بس. دوس الزرار واختار «السماح طول الوقت»، عشان المحل والإدارة يتابعوك والشاشة مقفولة.'}
      </Body>
      <Body muted>لو فتحتلك إعدادات التطبيق: ادخل على الأذونات، وبعدين الموقع.</Body>
      <Button testID="allow-location" variant="secondary" icon="map-marker-outline" title={denied ? 'اسمح بالموقع' : 'اسمح طول الوقت'} onPress={onAllow} />
    </Panel>
  );
}
