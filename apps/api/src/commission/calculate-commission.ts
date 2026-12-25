import {
  type CommissionRuleType,
  type FixedCommissionValue,
  type PercentageCommissionValue,
  type SlabCommissionValue,
  parsePercentToBasisPoints,
  validateCommissionValue,
} from './commission-value.validator';

export type { CommissionRuleType };

export interface CommissionRuleInput {
  type: CommissionRuleType;
  value: unknown;
}

const BASIS_POINTS_DIVISOR = 10000n;

function calculatePercentagePaise(transactionAmountInPaise: number, percent: number): number {
  const parsed = parsePercentToBasisPoints(percent);
  if (!parsed.valid) {
    throw new Error(`Invalid commission rule value: ${parsed.error}`);
  }

  const commission =
    (BigInt(transactionAmountInPaise) * BigInt(parsed.basisPoints)) / BASIS_POINTS_DIVISOR;
  return Number(commission);
}

export function calculateCommission(
  rule: CommissionRuleInput,
  transactionAmountInPaise: number,
): number {
  if (
    typeof transactionAmountInPaise !== 'number' ||
    !Number.isSafeInteger(transactionAmountInPaise) ||
    transactionAmountInPaise <= 0
  ) {
    throw new Error('transactionAmountInPaise must be a positive safe integer');
  }

  if (!rule || typeof rule !== 'object') {
    throw new Error('Invalid commission rule: rule must be an object');
  }

  const validation = validateCommissionValue(rule.type, rule.value);
  if (!validation.valid) {
    throw new Error(`Invalid commission rule value: ${validation.errors.join('; ')}`);
  }

  if (rule.type === 'PERCENTAGE') {
    const { percent } = validation.value as PercentageCommissionValue;
    return calculatePercentagePaise(transactionAmountInPaise, percent);
  }

  if (rule.type === 'FIXED') {
    const { amountPaise } = validation.value as FixedCommissionValue;
    return amountPaise;
  }

  const { slabs } = validation.value as SlabCommissionValue;
  const matchedSlab = slabs.find(
    (slab) =>
      transactionAmountInPaise >= slab.fromPaise &&
      (slab.toPaise === null || transactionAmountInPaise < slab.toPaise),
  );

  if (!matchedSlab) {
    return 0;
  }

  if (matchedSlab.kind === 'FIXED') {
    return matchedSlab.amountPaise;
  }

  return calculatePercentagePaise(transactionAmountInPaise, matchedSlab.percent);
}
