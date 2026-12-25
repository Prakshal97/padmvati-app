export type CommissionRuleType = 'PERCENTAGE' | 'FIXED' | 'SLAB';

export interface PercentageCommissionValue {
  percent: number;
}

export interface FixedCommissionValue {
  amountPaise: number;
}

export interface FixedSlab {
  fromPaise: number;
  toPaise: number | null;
  kind: 'FIXED';
  amountPaise: number;
}

export interface PercentageSlab {
  fromPaise: number;
  toPaise: number | null;
  kind: 'PERCENTAGE';
  percent: number;
}

export type CommissionSlab = FixedSlab | PercentageSlab;

export interface SlabCommissionValue {
  slabs: CommissionSlab[];
}

export type NormalizedCommissionValue =
  PercentageCommissionValue | FixedCommissionValue | SlabCommissionValue;

export type CommissionValidationResult =
  { valid: true; value: NormalizedCommissionValue } | { valid: false; errors: string[] };

const VALID_RULE_TYPES: readonly CommissionRuleType[] = ['PERCENTAGE', 'FIXED', 'SLAB'];
const FLOAT_EPSILON = 1e-9;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonNegativeSafeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function isValidRuleType(type: unknown): type is CommissionRuleType {
  return typeof type === 'string' && (VALID_RULE_TYPES as readonly string[]).includes(type);
}

export function parsePercentToBasisPoints(
  percent: unknown,
): { valid: true; percent: number; basisPoints: number } | { valid: false; error: string } {
  if (typeof percent !== 'number' || !Number.isFinite(percent)) {
    return { valid: false, error: 'percent must be a finite number' };
  }

  if (percent <= 0 || percent > 100) {
    return { valid: false, error: 'percent must be greater than 0 and at most 100' };
  }

  const scaled = percent * 100;
  const basisPoints = Math.round(scaled);

  if (Math.abs(scaled - basisPoints) > FLOAT_EPSILON) {
    return { valid: false, error: 'percent must have at most 2 decimal places' };
  }

  if (basisPoints < 1 || basisPoints > 10000) {
    return { valid: false, error: 'percent must be greater than 0 and at most 100' };
  }

  return { valid: true, percent, basisPoints };
}

export function validateCommissionValue(type: unknown, value: unknown): CommissionValidationResult {
  if (!isValidRuleType(type)) {
    return { valid: false, errors: ['type must be one of PERCENTAGE, FIXED, or SLAB'] };
  }

  if (!isPlainObject(value)) {
    return { valid: false, errors: ['value must be a JSON object'] };
  }

  if (type === 'PERCENTAGE') {
    const parsed = parsePercentToBasisPoints(value.percent);
    if (!parsed.valid) {
      return { valid: false, errors: [parsed.error] };
    }
    return { valid: true, value: { percent: parsed.percent } };
  }

  if (type === 'FIXED') {
    if (!isNonNegativeSafeInteger(value.amountPaise)) {
      return { valid: false, errors: ['amountPaise must be a non-negative safe integer'] };
    }
    return { valid: true, value: { amountPaise: value.amountPaise } };
  }

  return validateSlabsValue(value);
}

function validateSlabsValue(value: Record<string, unknown>): CommissionValidationResult {
  const { slabs } = value;

  if (!Array.isArray(slabs) || slabs.length === 0) {
    return { valid: false, errors: ['slabs must be a non-empty array'] };
  }

  const errors: string[] = [];
  const normalizedSlabs: CommissionSlab[] = [];

  for (let i = 0; i < slabs.length; i += 1) {
    const rawSlab = slabs[i];
    const prefix = `slabs[${i}]`;

    if (!isPlainObject(rawSlab)) {
      errors.push(`${prefix} must be an object`);
      continue;
    }

    const { fromPaise, toPaise, kind, amountPaise, percent } = rawSlab;

    let rangeValid = true;
    if (!isNonNegativeSafeInteger(fromPaise)) {
      errors.push(`${prefix}.fromPaise must be a non-negative safe integer`);
      rangeValid = false;
    }

    if (toPaise !== null && !isNonNegativeSafeInteger(toPaise)) {
      errors.push(`${prefix}.toPaise must be null or a non-negative safe integer`);
      rangeValid = false;
    }

    if (rangeValid && toPaise !== null && (fromPaise as number) >= (toPaise as number)) {
      errors.push(`${prefix}.fromPaise must be less than toPaise`);
      rangeValid = false;
    }

    if (kind === 'FIXED') {
      if ('percent' in rawSlab && percent !== undefined) {
        errors.push(`${prefix}.percent is not allowed when kind is FIXED`);
      }
      if (!isNonNegativeSafeInteger(amountPaise)) {
        errors.push(`${prefix}.amountPaise must be a non-negative safe integer when kind is FIXED`);
      } else if (rangeValid) {
        normalizedSlabs.push({
          fromPaise: fromPaise as number,
          toPaise: toPaise as number | null,
          kind: 'FIXED',
          amountPaise,
        });
      }
    } else if (kind === 'PERCENTAGE') {
      if ('amountPaise' in rawSlab && amountPaise !== undefined) {
        errors.push(`${prefix}.amountPaise is not allowed when kind is PERCENTAGE`);
      }
      const parsed = parsePercentToBasisPoints(percent);
      if (!parsed.valid) {
        errors.push(`${prefix}.${parsed.error}`);
      } else if (rangeValid) {
        normalizedSlabs.push({
          fromPaise: fromPaise as number,
          toPaise: toPaise as number | null,
          kind: 'PERCENTAGE',
          percent: parsed.percent,
        });
      }
    } else {
      errors.push(`${prefix}.kind must be either FIXED or PERCENTAGE`);
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const sortedSlabs = [...normalizedSlabs].sort((a, b) => a.fromPaise - b.fromPaise);

  for (let i = 0; i < sortedSlabs.length; i += 1) {
    const slab = sortedSlabs[i];

    if (slab.toPaise === null && i < sortedSlabs.length - 1) {
      errors.push('Only the last slab (by fromPaise) may have toPaise set to null');
    }

    if (i > 0) {
      const prev = sortedSlabs[i - 1];
      if (prev.toPaise !== null && slab.fromPaise < prev.toPaise) {
        errors.push(
          `Slabs overlap: [${prev.fromPaise}, ${prev.toPaise}) and [${slab.fromPaise}, ${slab.toPaise ?? 'null'})`,
        );
      }
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return { valid: true, value: { slabs: sortedSlabs } };
}
