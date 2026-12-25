import type { CommissionRuleType } from './commission-value.validator';

export const CommissionType = {
  PERCENTAGE: 'PERCENTAGE',
  FIXED: 'FIXED',
  SLAB: 'SLAB',
} as const satisfies Record<CommissionRuleType, CommissionRuleType>;

export type CommissionType = (typeof CommissionType)[keyof typeof CommissionType];

export const ServiceType = {
  RECHARGE: 'RECHARGE',
  BBPS: 'BBPS',
  DMT: 'DMT',
  AEPS: 'AEPS',
} as const;

export type ServiceType = (typeof ServiceType)[keyof typeof ServiceType];

export const COMMISSION_RULE_SELECT = {
  id: true,
  serviceType: true,
  type: true,
  value: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;
