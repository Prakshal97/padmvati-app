export const IST_TIMEZONE = 'Asia/Kolkata';
export const IST_OFFSET_MINUTES = 330;

const IST_OFFSET_MS = IST_OFFSET_MINUTES * 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface IstDayRange {
  start: Date;
  end: Date;
  dateString: string;
}

export interface ParsedIstDateRange {
  start: Date;
  end: Date;
}

export function getIstDayRange(now: Date = new Date()): IstDayRange {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new Error('now must be a valid Date');
  }

  const istShifted = new Date(now.getTime() + IST_OFFSET_MS);
  const year = istShifted.getUTCFullYear();
  const month = istShifted.getUTCMonth();
  const day = istShifted.getUTCDate();

  const dateString = `${year.toString().padStart(4, '0')}-${(month + 1)
    .toString()
    .padStart(2, '0')}-${day.toString().padStart(2, '0')}`;

  const startMs = Date.UTC(year, month, day) - IST_OFFSET_MS;
  return {
    start: new Date(startMs),
    end: new Date(startMs + MS_PER_DAY),
    dateString,
  };
}

export function parseIstDate(dateString: string): ParsedIstDateRange {
  if (typeof dateString !== 'string') {
    throw new Error('date must be a valid YYYY-MM-DD string');
  }

  const match = ISO_DATE_PATTERN.exec(dateString);
  if (!match) {
    throw new Error(`Invalid date "${dateString}": expected format YYYY-MM-DD`);
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const utcMidnight = new Date(Date.UTC(year, month - 1, day));
  if (
    utcMidnight.getUTCFullYear() !== year ||
    utcMidnight.getUTCMonth() !== month - 1 ||
    utcMidnight.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar date "${dateString}"`);
  }

  const startMs = utcMidnight.getTime() - IST_OFFSET_MS;
  return {
    start: new Date(startMs),
    end: new Date(startMs + MS_PER_DAY),
  };
}
