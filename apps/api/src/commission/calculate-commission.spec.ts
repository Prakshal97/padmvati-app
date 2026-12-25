import { calculateCommission } from './calculate-commission';

describe('calculateCommission', () => {
  describe('PERCENTAGE', () => {
    it('calculates exact floored integer paise without floating-point error', () => {
      expect(calculateCommission({ type: 'PERCENTAGE', value: { percent: 0.5 } }, 200000)).toBe(
        1000,
      );
      expect(calculateCommission({ type: 'PERCENTAGE', value: { percent: 0.5 } }, 10001)).toBe(50);
      expect(calculateCommission({ type: 'PERCENTAGE', value: { percent: 0.57 } }, 10000)).toBe(57);
      expect(calculateCommission({ type: 'PERCENTAGE', value: { percent: 100 } }, 12345)).toBe(
        12345,
      );
      expect(calculateCommission({ type: 'PERCENTAGE', value: { percent: 0.01 } }, 100)).toBe(0);
    });

    it('ignores extra fields such as isActive on the rule input', () => {
      const rule = { type: 'PERCENTAGE' as const, value: { percent: 0.5 }, isActive: false };
      expect(calculateCommission(rule, 200000)).toBe(1000);
    });
  });

  describe('FIXED', () => {
    it('returns amountPaise regardless of transaction amount', () => {
      const rule = { type: 'FIXED' as const, value: { amountPaise: 500 } };

      expect(calculateCommission(rule, 1)).toBe(500);
      expect(calculateCommission(rule, 10000)).toBe(500);
      expect(calculateCommission(rule, 5000000)).toBe(500);
    });
  });

  describe('SLAB', () => {
    it('applies the matching 2-slab rule to the whole amount with half-open boundaries', () => {
      const rule = {
        type: 'SLAB' as const,
        value: {
          slabs: [
            { fromPaise: 0, toPaise: 100000, kind: 'FIXED', amountPaise: 500 },
            { fromPaise: 100000, toPaise: null, kind: 'PERCENTAGE', percent: 0.4 },
          ],
        },
      };

      expect(calculateCommission(rule, 99999)).toBe(500);
      expect(calculateCommission(rule, 100000)).toBe(400);
      expect(calculateCommission(rule, 250000)).toBe(1000);
    });

    it('handles a 3-slab rule', () => {
      const rule = {
        type: 'SLAB' as const,
        value: {
          slabs: [
            { fromPaise: 0, toPaise: 50000, kind: 'FIXED', amountPaise: 200 },
            { fromPaise: 50000, toPaise: 200000, kind: 'FIXED', amountPaise: 600 },
            { fromPaise: 200000, toPaise: null, kind: 'PERCENTAGE', percent: 0.5 },
          ],
        },
      };

      expect(calculateCommission(rule, 49999)).toBe(200);
      expect(calculateCommission(rule, 50000)).toBe(600);
      expect(calculateCommission(rule, 199999)).toBe(600);
      expect(calculateCommission(rule, 200000)).toBe(1000);
    });

    it('returns 0 when amount falls in a gap between slabs or below the first slab', () => {
      const rule = {
        type: 'SLAB' as const,
        value: {
          slabs: [
            { fromPaise: 10000, toPaise: 50000, kind: 'FIXED', amountPaise: 300 },
            { fromPaise: 100000, toPaise: null, kind: 'PERCENTAGE', percent: 1 },
          ],
        },
      };

      expect(calculateCommission(rule, 5000)).toBe(0);
      expect(calculateCommission(rule, 75000)).toBe(0);
    });
  });

  describe('validation errors', () => {
    it('throws for invalid transaction amounts', () => {
      const rule = { type: 'FIXED' as const, value: { amountPaise: 500 } };

      expect(() => calculateCommission(rule, 0)).toThrow();
      expect(() => calculateCommission(rule, -1)).toThrow();
      expect(() => calculateCommission(rule, 1.5)).toThrow();
      expect(() => calculateCommission(rule, Number.NaN)).toThrow();
      expect(() => calculateCommission(rule, Number.POSITIVE_INFINITY)).toThrow();
    });

    it('throws for malformed rules', () => {
      expect(() =>
        calculateCommission({ type: 'PERCENTAGE', value: { percent: 0.571 } }, 10000),
      ).toThrow();
      expect(() =>
        calculateCommission({ type: 'FIXED', value: { amountPaise: -10 } }, 10000),
      ).toThrow();
      expect(() => calculateCommission({ type: 'SLAB', value: { slabs: [] } }, 10000)).toThrow();
      expect(() => calculateCommission({ type: 'FIXED', value: { percent: 1 } }, 10000)).toThrow();
    });
  });
});
