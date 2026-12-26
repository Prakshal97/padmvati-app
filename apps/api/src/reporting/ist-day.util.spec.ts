import { getIstDayRange, IST_OFFSET_MINUTES, IST_TIMEZONE, parseIstDate } from './ist-day.util';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

describe('ist-day.util', () => {
  it('exports Asia/Kolkata timezone and +330 minute offset', () => {
    expect(IST_TIMEZONE).toBe('Asia/Kolkata');
    expect(IST_OFFSET_MINUTES).toBe(330);
  });

  describe('getIstDayRange', () => {
    it('maps 2026-12-25T18:29:59.999Z to IST date 2026-12-25 (23:59:59.999 IST)', () => {
      const result = getIstDayRange(new Date('2026-12-25T18:29:59.999Z'));

      expect(result.dateString).toBe('2026-12-25');
      expect(result.start.toISOString()).toBe('2026-12-24T18:30:00.000Z');
      expect(result.end.toISOString()).toBe('2026-12-25T18:30:00.000Z');
      expect(result.end.getTime() - result.start.getTime()).toBe(MS_PER_DAY);
    });

    it('maps 2026-12-25T18:30:00.000Z to IST date 2026-12-26 (00:00:00.000 IST)', () => {
      const result = getIstDayRange(new Date('2026-12-25T18:30:00.000Z'));

      expect(result.dateString).toBe('2026-12-26');
      expect(result.start.toISOString()).toBe('2026-12-25T18:30:00.000Z');
      expect(result.end.toISOString()).toBe('2026-12-26T18:30:00.000Z');
      expect(result.end.getTime() - result.start.getTime()).toBe(MS_PER_DAY);
    });
  });

  describe('parseIstDate', () => {
    it('parses valid dates including leap day 2028-02-29 with an exact 24-hour range', () => {
      const dec26 = parseIstDate('2026-12-26');
      expect(dec26.start.toISOString()).toBe('2026-12-25T18:30:00.000Z');
      expect(dec26.end.toISOString()).toBe('2026-12-26T18:30:00.000Z');
      expect(dec26.end.getTime() - dec26.start.getTime()).toBe(MS_PER_DAY);

      const leapDay = parseIstDate('2028-02-29');
      expect(leapDay.start.toISOString()).toBe('2028-02-28T18:30:00.000Z');
      expect(leapDay.end.toISOString()).toBe('2028-02-29T18:30:00.000Z');
      expect(leapDay.end.getTime() - leapDay.start.getTime()).toBe(MS_PER_DAY);
    });

    it('handles the New Year boundary contiguously', () => {
      const dec31 = parseIstDate('2026-12-31');
      const jan01 = parseIstDate('2027-01-01');

      expect(dec31.end.toISOString()).toBe(jan01.start.toISOString());
      expect(dec31.end.toISOString()).toBe('2026-12-31T18:30:00.000Z');
    });

    it('rejects malformed and non-existent calendar dates', () => {
      expect(() => parseIstDate('2026-02-30')).toThrow();
      expect(() => parseIstDate('2026-02-29')).toThrow();
      expect(() => parseIstDate('2026-13-01')).toThrow();
      expect(() => parseIstDate('2026-00-10')).toThrow();
      expect(() => parseIstDate('26-12-01')).toThrow();
      expect(() => parseIstDate('2026-1-1')).toThrow();
      expect(() => parseIstDate('')).toThrow();
    });
  });
});
