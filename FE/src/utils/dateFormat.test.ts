import { describe, it, expect } from 'vitest';
import {
  formatDate,
  formatDateTime,
  getTodayVietnamIsoDate,
  getDayOfWeekFromIsoDate,
  toVietnamIsoDate,
} from './dateFormat';

describe('formatDate', () => {
  it('returns empty string for null or undefined', () => {
    expect(formatDate(null)).toBe('');
    expect(formatDate(undefined)).toBe('');
  });

  it('formats YYYY-MM-DD date strings into DD/MM/YYYY without timezone shift', () => {
    expect(formatDate('2026-10-15')).toBe('15/10/2026');
    expect(formatDate('2026-02-05')).toBe('05/02/2026');
  });

  it('formats Date instances into DD/MM/YYYY', () => {
    const d = new Date(2026, 9, 15);
    expect(formatDate(d)).toBe('15/10/2026');
  });

  it('formats UTC ISO timestamps in GMT+7 including midnight rollover', () => {
    expect(formatDate('2026-11-24T18:30:00.000Z')).toBe('25/11/2026');
  });
});

describe('getTodayVietnamIsoDate', () => {
  it('returns Vietnam GMT+7 date even between 00:00 and 07:00 VN time when UTC is previous day', () => {
    const utcEvening = new Date('2026-11-24T18:30:00.000Z');
    expect(getTodayVietnamIsoDate(utcEvening)).toBe('2026-11-25');
  });
});

describe('getDayOfWeekFromIsoDate', () => {
  it('returns the exact day of week for YYYY-MM-DD regardless of local timezone', () => {
    expect(getDayOfWeekFromIsoDate('2026-11-25')).toBe(3);
    expect(getDayOfWeekFromIsoDate('2026-11-29')).toBe(0);
  });

  it('converts full UTC ISO timestamps to GMT+7 before computing weekday', () => {
    expect(getDayOfWeekFromIsoDate('2026-05-31T20:00:00Z')).toBe(1);
  });
});

describe('formatDateTime', () => {
  it('returns empty string for null or undefined', () => {
    expect(formatDateTime(null)).toBe('');
    expect(formatDateTime(undefined)).toBe('');
  });

  it('formats UTC ISO timestamps in GMT+7 including midnight rollover', () => {
    expect(formatDateTime('2026-11-24T18:30:00.000Z')).toBe('25/11/2026 01:30');
    expect(formatDateTime('2026-10-15T02:05:00.000Z')).toBe('15/10/2026 09:05');
  });
});

describe('toVietnamIsoDate', () => {
  it('returns empty string for nullish or empty values', () => {
    expect(toVietnamIsoDate(null)).toBe('');
    expect(toVietnamIsoDate(undefined)).toBe('');
    expect(toVietnamIsoDate('')).toBe('');
  });

  it('preserves plain YYYY-MM-DD date strings', () => {
    expect(toVietnamIsoDate('2026-05-25')).toBe('2026-05-25');
  });

  it('converts UTC ISO timestamps to GMT+7 YYYY-MM-DD across midnight rollover', () => {
    expect(toVietnamIsoDate('2026-05-25T17:00:00Z')).toBe('2026-05-26');
    expect(toVietnamIsoDate('2026-05-25T16:59:59Z')).toBe('2026-05-25');
  });
});
