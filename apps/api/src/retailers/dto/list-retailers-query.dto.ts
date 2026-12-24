import { IsEnum, IsOptional } from 'class-validator';
import { KycStatus } from '../retailers.constants';

export class ListRetailersQueryDto {
  @IsOptional()
  @IsEnum(KycStatus)
  kycStatus?: KycStatus;
}
