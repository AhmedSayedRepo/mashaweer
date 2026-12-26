import { dateLocale } from '@mashaweer/shared';
/** Log times as Cairo clock time, with the seconds. */
function formatter(locale: string, options: Intl.DateTimeFormatOptions) {
  try {
    const f = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'Africa/Cairo' });
    return (iso: string) => f.format(new Date(iso));
  } catch {
    return (iso: string) => iso.slice(0, 19).replace('T', ' ');
  }
}

export const formatLogTime = formatter(dateLocale(), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', second: '2-digit' });

const clock = formatter('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
/** 09:32:11 in Cairo, or nothing when the phone sent no usable time. */
export const formatClock = (iso?: string) => (iso && !Number.isNaN(Date.parse(iso)) ? clock(iso) : '');
