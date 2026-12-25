import { validateCommissionValue } from './commission-value.validator';

describe('validateCommissionValue', () => {
  describe('PERCENTAGE', () => {
    it('normalizes valid percentage values and strips unknown keys', () => {
      const result = validateCommissionValue('PERCENTAGE', { percent: 0.57, extra: 'ignored' });

      expect(result).toEqual({ valid: true, value: { percent: 0.57 } });
    });

    it('rejects percent with 3 decimal places, zero, negative, or > 100', () => {
      expect(validateCommissionValue('PERCENTAGE', { percent: 0.571 }).valid).toBe(false);
      expect(validateCommissionValue('PERCENTAGE', { percent: 0.001 }).valid).toBe(false);
      expect(validateCommissionValue('PERCENTAGE', { percent: 0 }).valid).toBe(false);
      expect(validateCommissionValue('PERCENTAGE', { percent: -1 }).valid).toBe(false);
      expect(validateCommissionValue('PERCENTAGE', { percent: 100.01 }).valid).toBe(false);
      expect(validateCommissionValue('PERCENTAGE', { percent: '0.5' }).valid).toBe(false);
      expect(validateCommissionValue('PERCENTAGE', { amountPaise: 100 }).valid).toBe(false);
    });
  });

  describe('FIXED', () => {
    it('normalizes valid fixed values and strips unknown keys', () => {
      expect(validateCommissionValue('FIXED', { amountPaise: 500, extra: true })).toEqual({
        valid: true,
        value: { amountPaise: 500 },
      });
      expect(validateCommissionValue('FIXED', { amountPaise: 0 })).toEqual({
        valid: true,
        value: { amountPaise: 0 },
      });
    });

    it('rejects negative, fractional, or wrong-shape fixed values', () => {
      expect(validateCommissionValue('FIXED', { amountPaise: -1 }).valid).toBe(false);
      expect(validateCommissionValue('FIXED', { amountPaise: 12.5 }).valid).toBe(false);
      expect(validateCommissionValue('FIXED', { percent: 1 }).valid).toBe(false);
      expect(validateCommissionValue('FIXED', null).valid).toBe(false);
    });
  });

  describe('SLAB', () => {
    it('sorts slabs by fromPaise, allows gaps, and strips unknown keys', () => {
      const result = validateCommissionValue('SLAB', {
        extra: 1,
        slabs: [
          { fromPaise: 200000, toPaise: null, kind: 'PERCENTAGE', percent: 0.5, note: 'top' },
          { fromPaise: 0, toPaise: 100000, kind: 'FIXED', amountPaise: 500, note: 'base' },
        ],
      });

      expect(result).toEqual({
        valid: true,
        value: {
          slabs: [
            { fromPaise: 0, toPaise: 100000, kind: 'FIXED', amountPaise: 500 },
            { fromPaise: 200000, toPaise: null, kind: 'PERCENTAGE', percent: 0.5 },
          ],
        },
      });
    });

    it('rejects empty slabs', () => {
      expect(validateCommissionValue('SLAB', { slabs: [] }).valid).toBe(false);
    });

    it('rejects overlapping slabs', () => {
      const result = validateCommissionValue('SLAB', {
        slabs: [
          { fromPaise: 0, toPaise: 100000, kind: 'FIXED', amountPaise: 500 },
          { fromPaise: 99999, toPaise: 200000, kind: 'FIXED', amountPaise: 700 },
        ],
      });

      expect(result.valid).toBe(false);
    });

    it('rejects null toPaise on a non-last slab', () => {
      const result = validateCommissionValue('SLAB', {
        slabs: [
          { fromPaise: 0, toPaise: null, kind: 'FIXED', amountPaise: 500 },
          { fromPaise: 100000, toPaise: 200000, kind: 'FIXED', amountPaise: 700 },
        ],
      });

      expect(result.valid).toBe(false);
    });

    it('rejects kind/field mismatches', () => {
      expect(
        validateCommissionValue('SLAB', {
          slabs: [{ fromPaise: 0, toPaise: 100, kind: 'FIXED', percent: 1 }],
        }).valid,
      ).toBe(false);

      expect(
        validateCommissionValue('SLAB', {
          slabs: [{ fromPaise: 0, toPaise: 100, kind: 'FIXED', amountPaise: 50, percent: 1 }],
        }).valid,
      ).toBe(false);

      expect(
        validateCommissionValue('SLAB', {
          slabs: [{ fromPaise: 0, toPaise: 100, kind: 'PERCENTAGE', amountPaise: 50 }],
        }).valid,
      ).toBe(false);

      expect(
        validateCommissionValue('SLAB', {
          slabs: [
            {
              fromPaise: 0,
              toPaise: 100,
              kind: 'PERCENTAGE',
              percent: 1,
              amountPaise: 50,
            },
          ],
        }).valid,
      ).toBe(false);
    });

    it('rejects negative amounts, inverted ranges, and non-integer bounds', () => {
      expect(
        validateCommissionValue('SLAB', {
          slabs: [{ fromPaise: -1, toPaise: 100, kind: 'FIXED', amountPaise: 10 }],
        }).valid,
      ).toBe(false);

      expect(
        validateCommissionValue('SLAB', {
          slabs: [{ fromPaise: 100, toPaise: 100, kind: 'FIXED', amountPaise: 10 }],
        }).valid,
      ).toBe(false);

      expect(
        validateCommissionValue('SLAB', {
          slabs: [{ fromPaise: 0, toPaise: 100.5, kind: 'FIXED', amountPaise: 10 }],
        }).valid,
      ).toBe(false);

      expect(
        validateCommissionValue('SLAB', {
          slabs: [{ fromPaise: 0, toPaise: 100, kind: 'FIXED', amountPaise: -1 }],
        }).valid,
      ).toBe(false);
    });

    it('rejects wrong shape for SLAB and unknown rule type', () => {
      expect(validateCommissionValue('SLAB', { percent: 1 }).valid).toBe(false);
      expect(validateCommissionValue('UNKNOWN', { amountPaise: 100 }).valid).toBe(false);
    });
  });
});
