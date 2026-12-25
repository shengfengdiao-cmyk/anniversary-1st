export interface DaysMatterDiff {
  years: number;
  months: number;
  days: number;
  hours: string;
  minutes: string;
  seconds: string;
  totalDays: number;
  weekday: string;
  weekdayEn: string;
  formattedStartDate: string;
  monthNumber: string;
  dayNumber: string;
  isFuture: boolean;
}

export interface DaysMatterOptions {
  /**
   * Optional fixed timezone offset in minutes ahead of UTC (e.g. 480 for UTC+8).
   * When omitted, uses the local timezone of the passed `now` Date object.
   */
  timeZoneOffsetMinutes?: number;
}

const WEEKDAYS_ZH = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'] as const;
const WEEKDAYS_EN = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

function parseYmd(dateStr: string): { year: number; month: number; day: number } | null {
  if (typeof dateStr !== 'string') return null;
  const match = dateStr.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isInteger(year) || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const verify = new Date(Date.UTC(year, month - 1, day));
  if (
    verify.getUTCFullYear() !== year ||
    verify.getUTCMonth() !== month - 1 ||
    verify.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function getDateTimeParts(
  now: Date,
  timeZoneOffsetMinutes?: number,
): { year: number; month: number; day: number; hours: number; minutes: number; seconds: number } {
  const validNow = now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  if (typeof timeZoneOffsetMinutes === 'number' && Number.isFinite(timeZoneOffsetMinutes)) {
    const shifted = new Date(validNow.getTime() + timeZoneOffsetMinutes * 60_000);
    return {
      year: shifted.getUTCFullYear(),
      month: shifted.getUTCMonth() + 1,
      day: shifted.getUTCDate(),
      hours: shifted.getUTCHours(),
      minutes: shifted.getUTCMinutes(),
      seconds: shifted.getUTCSeconds(),
    };
  }
  return {
    year: validNow.getFullYear(),
    month: validNow.getMonth() + 1,
    day: validNow.getDate(),
    hours: validNow.getHours(),
    minutes: validNow.getMinutes(),
    seconds: validNow.getSeconds(),
  };
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Computes the exact calendar difference (years, months, days) between a YYYY-MM-DD
 * start date and `now`, matching DaysMatter's calendar arithmetic.
 *
 * Example:
 * - startDate = '2021-10-06', now = '2026-12-04' -> { years: 5, months: 1, days: 28, weekday: '星期三' }
 * - startDate = '2021-10-06', now = '2026-12-25' -> { years: 5, months: 2, days: 19, weekday: '星期三' }
 */
export function diffYearMonthDay(
  startDate: string,
  now: Date = new Date(),
  options?: DaysMatterOptions,
): DaysMatterDiff {
  const start = parseYmd(startDate);
  if (!start) {
    return {
      years: 0,
      months: 0,
      days: 0,
      hours: '00',
      minutes: '00',
      seconds: '00',
      totalDays: 0,
      weekday: '',
      weekdayEn: '',
      formattedStartDate: typeof startDate === 'string' ? startDate.trim() : '',
      monthNumber: '01',
      dayNumber: '01',
      isFuture: false,
    };
  }

  const startUtcMs = Date.UTC(start.year, start.month - 1, start.day);
  const startDayOfWeek = new Date(startUtcMs).getUTCDay();
  const weekday = WEEKDAYS_ZH[startDayOfWeek] ?? '';
  const weekdayEn = WEEKDAYS_EN[startDayOfWeek] ?? '';
  const monthNumber = String(start.month).padStart(2, '0');
  const dayNumber = String(start.day).padStart(2, '0');
  const formattedStartDate = `${start.year}-${monthNumber}-${dayNumber}`;

  const target = getDateTimeParts(now, options?.timeZoneOffsetMinutes);
  const targetUtcMs = Date.UTC(target.year, target.month - 1, target.day);

  if (targetUtcMs < startUtcMs) {
    return {
      years: 0,
      months: 0,
      days: 0,
      hours: '00',
      minutes: '00',
      seconds: '00',
      totalDays: 0,
      weekday,
      weekdayEn,
      formattedStartDate,
      monthNumber,
      dayNumber,
      isFuture: true,
    };
  }

  const totalDays = Math.round((targetUtcMs - startUtcMs) / 86_400_000);

  let years = target.year - start.year;
  let months = target.month - start.month;
  let days = target.day - start.day;

  if (days < 0) {
    months -= 1;
    const prevMonthYear = target.month === 1 ? target.year - 1 : target.year;
    const prevMonth = target.month === 1 ? 12 : target.month - 1;
    const prevMonthDays = daysInMonth(prevMonthYear, prevMonth);
    const clampedStartDay = Math.min(start.day, prevMonthDays);
    days = target.day + (prevMonthDays - clampedStartDay);
  }

  if (months < 0) {
    years -= 1;
    months += 12;
  }

  return {
    years: Math.max(0, years),
    months: Math.max(0, months),
    days: Math.max(0, days),
    hours: String(target.hours).padStart(2, '0'),
    minutes: String(target.minutes).padStart(2, '0'),
    seconds: String(target.seconds).padStart(2, '0'),
    totalDays,
    weekday,
    weekdayEn,
    formattedStartDate,
    monthNumber,
    dayNumber,
    isFuture: false,
  };
}
