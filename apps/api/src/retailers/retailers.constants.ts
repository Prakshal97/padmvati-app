export const KycStatus = {
  PENDING: 'PENDING',
  VERIFIED: 'VERIFIED',
  REJECTED: 'REJECTED',
} as const;

export type KycStatus = (typeof KycStatus)[keyof typeof KycStatus];

export type ReviewableKycStatus = Exclude<KycStatus, 'PENDING'>;

export const RETAILER_PROFILE_SELECT = {
  id: true,
  userId: true,
  shopName: true,
  address: true,
  kycStatus: true,
  createdAt: true,
  updatedAt: true,
} as const;

export const RETAILER_PROFILE_WITH_USER_SELECT = {
  ...RETAILER_PROFILE_SELECT,
  user: {
    select: {
      name: true,
      phone: true,
    },
  },
} as const;
