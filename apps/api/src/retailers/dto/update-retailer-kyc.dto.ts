import { IsIn } from 'class-validator';
import { KycStatus, type ReviewableKycStatus } from '../retailers.constants';

const ALLOWED_REVIEW_STATUSES: readonly ReviewableKycStatus[] = [
  KycStatus.VERIFIED,
  KycStatus.REJECTED,
];

export class UpdateRetailerKycDto {
  @IsIn(ALLOWED_REVIEW_STATUSES, {
    message: 'kycStatus must be either VERIFIED or REJECTED',
  })
  kycStatus!: ReviewableKycStatus;
}
