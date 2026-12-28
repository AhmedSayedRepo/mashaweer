import { tr } from './i18n';
import { minutesAr } from './report';

/** One week of the campaign, as admin_weekly_numbers returns it. Weeks start on Saturday. */
export type WeekNumbers = {
  from: string;
  to: string;
  /** The last day counted for "asked every day": a day that is not over yet is left out. */
  counted_to: string;
  shops_ordered: number;
  shops_every_day: number;
  /** Courier days with a shift or an accepted order. Null: shifts were not recorded yet. */
  shift_days: number | null;
  shift_delivered: number | null;
  avg_accept_min: number | null;
  cancelled_unaccepted: number;
  trial_shops: number;
  trial_paid: number;
  second_week_couriers: number;
  second_week_stayed: number;
};

export type WeeklyReport = { shifts_since: string; weeks: WeekNumbers[] };

export type WeeklyFigure = { key: string; label: string; value: string; target?: string };

const of = (n: number, all: number) => tr('{0} من أصل {1}', n, all);

/** The six numbers of one week, in the order they are followed. */
export function weeklyFigures(w: WeekNumbers): WeeklyFigure[] {
  return [
    {
      key: 'shops',
      label: tr('محلات طلبت كل يوم'),
      value: w.shops_ordered ? of(w.shops_every_day, w.shops_ordered) : tr('مفيش أوردرات'),
    },
    {
      key: 'per_shift',
      label: tr('أوردرات اتسلّمت لكل طيار في الوردية'),
      value:
        w.shift_days == null
          ? tr('مش متسجّل')
          : w.shift_days
            ? String(Math.round(((w.shift_delivered ?? 0) / w.shift_days) * 10) / 10)
            : tr('مفيش ورديات'),
      target: tr('10 أو أكتر'),
    },
    {
      key: 'accept',
      label: tr('دقايق من طلب المحل لقبول الطيار'),
      value: w.avg_accept_min == null ? '—' : minutesAr(w.avg_accept_min),
      target: tr('أقل من 5 دقايق'),
    },
    {
      key: 'unaccepted',
      label: tr('أوردرات اتلغت قبل ما طيار يقبلها'),
      value: String(w.cancelled_unaccepted),
    },
    {
      key: 'trials',
      label: tr('محلات التجربة اللي دفعت'),
      value: w.trial_shops ? of(w.trial_paid, w.trial_shops) : tr('مفيش محلات تجربة'),
      target: tr('النص على الأقل'),
    },
    {
      key: 'stayed',
      label: tr('طيارين كمّلوا للأسبوع التاني'),
      value: w.second_week_couriers ? of(w.second_week_stayed, w.second_week_couriers) : tr('لسه بدري'),
    },
  ];
}

/** The last day without a shift fee, while the campaign is on and the free weeks still run; null otherwise. */
export const freeUntil = (lastFreeDay: string | null | undefined, today: string, campaign: boolean): string | null =>
  campaign && lastFreeDay && lastFreeDay >= today ? lastFreeDay : null;
