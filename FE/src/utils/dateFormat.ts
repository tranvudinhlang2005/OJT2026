const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;

function toVietnamDateParts(date: Date) {
  const vnDate = new Date(date.getTime() + VIETNAM_OFFSET_MS);
  return {
    day: String(vnDate.getUTCDate()).padStart(2, '0'),
    month: String(vnDate.getUTCMonth() + 1).padStart(2, '0'),
    year: vnDate.getUTCFullYear(),
    hours: String(vnDate.getUTCHours()).padStart(2, '0'),
    minutes: String(vnDate.getUTCMinutes()).padStart(2, '0'),
  };
}

export function formatDateTime(value?: string | number | Date | null): string {
  if (!value) {
    return '';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  const { day, month, year, hours, minutes } = toVietnamDateParts(date);
  return `${day}/${month}/${year} ${hours}:${minutes}`;
}

export function formatDate(value?: string | number | Date | null): string {
  if (!value) {
    return '';
  }

  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    const [year, month, day] = value.trim().split('-');
    return `${day}/${month}/${year}`;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  const { day, month, year } = toVietnamDateParts(date);
  return `${day}/${month}/${year}`;
}

export function toVietnamIsoDate(value?: string | number | Date | null): string {
  if (!value) {
    return '';
  }

  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    return value.trim();
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return new Date(date.getTime() + VIETNAM_OFFSET_MS).toISOString().slice(0, 10);
}

export function getTodayVietnamIsoDate(now: Date = new Date()): string {
  return toVietnamIsoDate(now);
}

export function getDayOfWeekFromIsoDate(isoDate: string): number {
  const trimmed = isoDate.trim();
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : toVietnamIsoDate(trimmed);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(normalized);
  if (match) {
    return new Date(
      Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    ).getUTCDay();
  }
  return Number.NaN;
}
