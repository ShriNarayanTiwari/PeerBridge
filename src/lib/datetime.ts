const IANA_ABBR_OVERRIDES: Record<string, string> = {
  'Asia/Calcutta': 'IST',
  'Asia/Kolkata': 'IST',
  'Asia/Singapore': 'SGT',
  'Asia/Tokyo': 'JST',
  'Asia/Dubai': 'GST',
  'Europe/London': 'GMT',
  'UTC': 'UTC',
  'Etc/UTC': 'UTC',
};

function formatUtcOffset(date: Date): string {
  const offsetMinutes = -date.getTimezoneOffset();
  if (offsetMinutes === 0) return 'UTC+0';
  const sign = offsetMinutes > 0 ? '+' : '-';
  const absMin = Math.abs(offsetMinutes);
  const hours = Math.floor(absMin / 60);
  const mins = absMin % 60;
  return mins === 0
    ? `UTC${sign}${hours}`
    : `UTC${sign}${hours}:${String(mins).padStart(2, '0')}`;
}

export function getShortTimeZoneAbbr(date: Date = new Date()): string {
  try {
    const iana = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (iana && IANA_ABBR_OVERRIDES[iana]) {
      return IANA_ABBR_OVERRIDES[iana];
    }

    const parts = new Intl.DateTimeFormat('en-US', {
      timeZoneName: 'short',
    }).formatToParts(date);
    const tzPart = parts.find((p) => p.type === 'timeZoneName')?.value?.trim() || '';

    // Normalize GMT+5:30 / UTC+5:30 in India to IST
    if (tzPart === 'GMT+5:30' || tzPart === 'UTC+5:30') {
      return 'IST';
    }
    if (tzPart && !/^(GMT|UTC)[+-]/i.test(tzPart)) {
      return tzPart;
    }
  } catch {
    // Fall through to offset fallback
  }

  return '';
}

export function getUserTimeZone(): string {
  const now = new Date();
  const utcOffset = formatUtcOffset(now);
  const abbr = getShortTimeZoneAbbr(now);

  if (abbr && abbr !== 'UTC') {
    return `${abbr} (${utcOffset})`;
  }
  if (abbr === 'UTC') {
    return 'UTC (UTC+0)';
  }
  return utcOffset;
}

export function formatSlotDate(isoUtc: string): string {
  const date = new Date(isoUtc);
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export function formatSlotTimeRange(startIsoUtc: string, endIsoUtc: string): string {
  const start = new Date(startIsoUtc);
  const end = new Date(endIsoUtc);
  const startStr = new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(start);
  const endStr = new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(end);
  const abbr = getShortTimeZoneAbbr(end) || formatUtcOffset(end);
  return `${startStr} – ${endStr} ${abbr}`;
}

export function formatFullSlotLocal(startIsoUtc: string, endIsoUtc: string): string {
  return `${formatSlotDate(startIsoUtc)} · ${formatSlotTimeRange(startIsoUtc, endIsoUtc)}`;
}

export function getDurationMinutes(startIsoUtc: string, endIsoUtc: string): number {
  return Math.max(
    1,
    Math.round((new Date(endIsoUtc).getTime() - new Date(startIsoUtc).getTime()) / (1000 * 60))
  );
}

export function formatShortDate(isoUtc: string): string {
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(isoUtc));
}

export function formatLocalDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function capitalizeLevel(level: string): string {
  if (!level) return '';
  return level.charAt(0).toUpperCase() + level.slice(1);
}
