export interface DateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

export interface HolidayItem {
  date: string; // YYYY-MM-DD
  label: string;
}

export interface SavedCountdown {
  id: string;
  label: string;
  endDate: string; // YYYY-MM-DD
  createdAt: string;
}

export interface DayOfWeekStat {
  dayIndex: number; // 0 (Sun) - 6 (Sat)
  shortName: string;
  fullName: string;
  isWeekend: boolean;
  totalCount: number;
  holidayCount: number;
  workingCount: number;
}

export interface PendingDaysResult {
  isValid: boolean;
  startDate: string;
  endDate: string;
  countedFromDate: string | null;
  includeToday: boolean;
  isPast: boolean;
  isToday: boolean;
  daysOverdue: number;
  totalCalendarDiff: number; // endEpoch - startEpoch
  totalDaysPending: number;
  workingDaysPending: number;
  weekendDaysCount: number;
  holidayWeekdayCount: number;
  holidaysInRangeCount: number;
  nonWorkingDaysCount: number;
  weeks: number;
  remainingDays: number;
  workingPercent: number;
  dayOfWeekBreakdown: DayOfWeekStat[];
}

const MS_PER_DAY = 86_400_000;

export const WEEKDAY_NAMES = [
  { dayIndex: 0, shortName: "Sun", fullName: "Sunday" },
  { dayIndex: 1, shortName: "Mon", fullName: "Monday" },
  { dayIndex: 2, shortName: "Tue", fullName: "Tuesday" },
  { dayIndex: 3, shortName: "Wed", fullName: "Wednesday" },
  { dayIndex: 4, shortName: "Thu", fullName: "Thursday" },
  { dayIndex: 5, shortName: "Fri", fullName: "Friday" },
  { dayIndex: 6, shortName: "Sat", fullName: "Saturday" },
] as const;

export const DEFAULT_WEEKEND_DAYS = [0, 6]; // Sunday & Saturday

export function getTodayDateString(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseDateParts(dateStr: string): DateParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

export function dateStringToEpochDay(dateStr: string): number | null {
  const parts = parseDateParts(dateStr);
  if (!parts) return null;
  return Math.floor(Date.UTC(parts.year, parts.month - 1, parts.day) / MS_PER_DAY);
}

export function epochDayToDateString(epochDay: number): string {
  const dt = new Date(epochDay * MS_PER_DAY);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * 1970-01-01 (epochDay 0) was Thursday (4).
 */
export function epochDayToDow(epochDay: number): number {
  return (((epochDay + 4) % 7) + 7) % 7;
}

export function addDaysToDateString(dateStr: string, days: number): string {
  const epoch = dateStringToEpochDay(dateStr);
  if (epoch === null) return dateStr;
  return epochDayToDateString(epoch + days);
}

export function formatDisplayDate(dateStr: string): string {
  const parts = parseDateParts(dateStr);
  if (!parts) return dateStr;
  const dt = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(dt);
}

export function getPresetEndDate(
  preset: "7d" | "14d" | "30d" | "90d" | "eom" | "eoq" | "eoy",
  baseDateStr: string = getTodayDateString()
): string {
  const parts = parseDateParts(baseDateStr);
  if (!parts) return baseDateStr;

  switch (preset) {
    case "7d":
      return addDaysToDateString(baseDateStr, 7);
    case "14d":
      return addDaysToDateString(baseDateStr, 14);
    case "30d":
      return addDaysToDateString(baseDateStr, 30);
    case "90d":
      return addDaysToDateString(baseDateStr, 90);
    case "eom": {
      const lastDay = new Date(Date.UTC(parts.year, parts.month, 0)).getUTCDate();
      return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
    }
    case "eoq": {
      const quarterEndMonth = Math.ceil(parts.month / 3) * 3;
      const lastDay = new Date(Date.UTC(parts.year, quarterEndMonth, 0)).getUTCDate();
      return `${parts.year}-${String(quarterEndMonth).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
    }
    case "eoy":
      return `${parts.year}-12-31`;
  }
}

export function calculatePendingDays(params: {
  startDate: string;
  endDate: string;
  includeToday: boolean;
  weekendDays?: number[];
  holidayDates?: string[];
}): PendingDaysResult {
  const {
    startDate,
    endDate,
    includeToday,
    weekendDays = DEFAULT_WEEKEND_DAYS,
    holidayDates = [],
  } = params;

  const startEpoch = dateStringToEpochDay(startDate);
  const endEpoch = dateStringToEpochDay(endDate);
  const weekendSet = new Set(weekendDays.filter((d) => d >= 0 && d <= 6));

  const emptyBreakdown: DayOfWeekStat[] = WEEKDAY_NAMES.map((w) => ({
    dayIndex: w.dayIndex,
    shortName: w.shortName,
    fullName: w.fullName,
    isWeekend: weekendSet.has(w.dayIndex),
    totalCount: 0,
    holidayCount: 0,
    workingCount: 0,
  }));

  if (startEpoch === null || endEpoch === null) {
    return {
      isValid: false,
      startDate,
      endDate,
      countedFromDate: null,
      includeToday,
      isPast: false,
      isToday: false,
      daysOverdue: 0,
      totalCalendarDiff: 0,
      totalDaysPending: 0,
      workingDaysPending: 0,
      weekendDaysCount: 0,
      holidayWeekdayCount: 0,
      holidaysInRangeCount: 0,
      nonWorkingDaysCount: 0,
      weeks: 0,
      remainingDays: 0,
      workingPercent: 0,
      dayOfWeekBreakdown: emptyBreakdown,
    };
  }

  const totalCalendarDiff = endEpoch - startEpoch;
  const isPast = endEpoch < startEpoch;
  const isToday = endEpoch === startEpoch;
  const daysOverdue = isPast ? startEpoch - endEpoch : 0;

  const rangeStart = includeToday ? startEpoch : startEpoch + 1;
  const rangeEnd = endEpoch;

  if (rangeEnd < rangeStart) {
    return {
      isValid: true,
      startDate,
      endDate,
      countedFromDate: null,
      includeToday,
      isPast,
      isToday,
      daysOverdue,
      totalCalendarDiff,
      totalDaysPending: 0,
      workingDaysPending: 0,
      weekendDaysCount: 0,
      holidayWeekdayCount: 0,
      holidaysInRangeCount: 0,
      nonWorkingDaysCount: 0,
      weeks: 0,
      remainingDays: 0,
      workingPercent: 0,
      dayOfWeekBreakdown: emptyBreakdown,
    };
  }

  const totalDaysPending = rangeEnd - rangeStart + 1;
  const fullWeeks = Math.floor(totalDaysPending / 7);
  const rem = totalDaysPending % 7;
  const startDow = epochDayToDow(rangeStart);

  // O(1) per-weekday distribution
  const totalPerDow = new Array<number>(7).fill(fullWeeks);
  for (let offset = 0; offset < rem; offset++) {
    totalPerDow[(startDow + offset) % 7] += 1;
  }

  let weekendDaysCount = 0;
  for (let dow = 0; dow < 7; dow++) {
    if (weekendSet.has(dow)) {
      weekendDaysCount += totalPerDow[dow];
    }
  }

  // Deduplicate valid holidays and count those inside [rangeStart, rangeEnd]
  const uniqueHolidayEpochs = new Set<number>();
  for (const h of holidayDates) {
    const hEpoch = dateStringToEpochDay(h);
    if (hEpoch !== null && hEpoch >= rangeStart && hEpoch <= rangeEnd) {
      uniqueHolidayEpochs.add(hEpoch);
    }
  }

  const holidaysPerDow = new Array<number>(7).fill(0);
  let holidayWeekdayCount = 0;
  for (const hEpoch of uniqueHolidayEpochs) {
    const dow = epochDayToDow(hEpoch);
    holidaysPerDow[dow] += 1;
    if (!weekendSet.has(dow)) {
      holidayWeekdayCount += 1;
    }
  }

  const holidaysInRangeCount = uniqueHolidayEpochs.size;
  const nonWorkingDaysCount = weekendDaysCount + holidayWeekdayCount;
  const workingDaysPending = Math.max(0, totalDaysPending - nonWorkingDaysCount);
  const workingPercent =
    totalDaysPending > 0 ? Math.round((workingDaysPending / totalDaysPending) * 1000) / 10 : 0;

  const dayOfWeekBreakdown: DayOfWeekStat[] = WEEKDAY_NAMES.map((w) => {
    const totalCount = totalPerDow[w.dayIndex];
    const isWeekend = weekendSet.has(w.dayIndex);
    const holidayCount = holidaysPerDow[w.dayIndex];
    const workingCount = isWeekend ? 0 : Math.max(0, totalCount - holidayCount);
    return {
      dayIndex: w.dayIndex,
      shortName: w.shortName,
      fullName: w.fullName,
      isWeekend,
      totalCount,
      holidayCount,
      workingCount,
    };
  });

  return {
    isValid: true,
    startDate,
    endDate,
    countedFromDate: epochDayToDateString(rangeStart),
    includeToday,
    isPast,
    isToday,
    daysOverdue,
    totalCalendarDiff,
    totalDaysPending,
    workingDaysPending,
    weekendDaysCount,
    holidayWeekdayCount,
    holidaysInRangeCount,
    nonWorkingDaysCount,
    weeks: Math.floor(totalDaysPending / 7),
    remainingDays: totalDaysPending % 7,
    workingPercent,
    dayOfWeekBreakdown,
  };
}

export interface CalendarCell {
  date: string | null; // null for leading/trailing padding cells
  dayNumber: number | null;
  dow: number; // 0-6
}

export function getMonthCalendarCells(year: number, month: number): CalendarCell[] {
  const firstDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: CalendarCell[] = [];

  for (let i = 0; i < firstDow; i++) {
    cells.push({ date: null, dayNumber: null, dow: i });
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const dow = (firstDow + day - 1) % 7;
    cells.push({ date, dayNumber: day, dow });
  }

  while (cells.length % 7 !== 0) {
    cells.push({ date: null, dayNumber: null, dow: cells.length % 7 });
  }

  return cells;
}
