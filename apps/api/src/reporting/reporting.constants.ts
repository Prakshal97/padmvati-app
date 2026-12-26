export const ServiceType = {
  RECHARGE: 'RECHARGE',
  BBPS: 'BBPS',
  DMT: 'DMT',
  AEPS: 'AEPS',
} as const;

export type ServiceType = (typeof ServiceType)[keyof typeof ServiceType];

export const REAL_SERVICE_TYPES: readonly ServiceType[] = [
  ServiceType.RECHARGE,
  ServiceType.BBPS,
  ServiceType.DMT,
  ServiceType.AEPS,
];

export const REPORTING_TRANSACTION_SELECT = {
  id: true,
  type: true,
  status: true,
  amountInPaise: true,
  description: true,
  createdAt: true,
  wallet: {
    select: {
      user: {
        select: {
          id: true,
          name: true,
          phone: true,
          retailerProfile: {
            select: {
              shopName: true,
            },
          },
        },
      },
    },
  },
} as const;
