import { useState, useMemo } from 'react';
import { formatDate, toVietnamIsoDate } from '../utils/dateFormat';

export interface WeekRange {
  from: string;
  to: string;
  display: string;
}

export interface DateRange {
  from: string;
  to: string;
}

export function formatVietnamDate(d: Date): string {
  return toVietnamIsoDate(d);
}

function parseIsoToUtcDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function addUtcDays(date: Date, days: number): Date {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function toIsoDateUtc(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function getMondayUtc(isoDate: string): Date {
  const date = parseIsoToUtcDate(isoDate);
  const day = date.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  return addUtcDays(date, diff);
}

export function calculateWeekRange(baseDate: Date, weekOffset: number): WeekRange {
  const baseIso = formatVietnamDate(baseDate);
  const shifted = addUtcDays(parseIsoToUtcDate(baseIso), weekOffset * 7);
  const mon = getMondayUtc(toIsoDateUtc(shifted));
  const sun = addUtcDays(mon, 6);

  const fromDateStr = toIsoDateUtc(mon);
  const toDateStr = toIsoDateUtc(sun);

  return {
    from: fromDateStr,
    to: toDateStr,
    display: `${formatDate(fromDateStr)} - ${formatDate(toDateStr)}`,
  };
}

export function calculateAllWeeksRange(baseDate: Date): DateRange {
  const currentMon = getMondayUtc(formatVietnamDate(baseDate));
  const startMon = addUtcDays(currentMon, -42);
  const endSun = addUtcDays(startMon, 90);

  return {
    from: toIsoDateUtc(startMon),
    to: toIsoDateUtc(endSun),
  };
}

export function getWeekGroupKey(dateStr: string): { weekKey: string; weekLabel: string } {
  const normalized = toVietnamIsoDate(dateStr) || dateStr;
  const mon = getMondayUtc(normalized);
  const sun = addUtcDays(mon, 6);
  const monStr = toIsoDateUtc(mon);
  const sunStr = toIsoDateUtc(sun);
  return {
    weekKey: monStr,
    weekLabel: `${formatDate(monStr)} - ${formatDate(sunStr)}`,
  };
}

export function useWeekNavigation(initialOffset: number | null = 0) {
  const [weekOffset, setWeekOffset] = useState<number | null>(initialOffset);
  const [baseDate] = useState(() => new Date());
  const todayStr = useMemo(() => formatVietnamDate(baseDate), [baseDate]);

  const weekRange = useMemo<WeekRange | null>(() => {
    if (weekOffset === null) return null;
    return calculateWeekRange(baseDate, weekOffset);
  }, [weekOffset, baseDate]);

  const queryRange = useMemo<DateRange>(() => {
    if (weekRange) {
      return { from: weekRange.from, to: weekRange.to };
    }
    return calculateAllWeeksRange(baseDate);
  }, [weekRange, baseDate]);

  return {
    weekOffset,
    setWeekOffset,
    weekRange,
    queryRange,
    todayStr,
  };
}
