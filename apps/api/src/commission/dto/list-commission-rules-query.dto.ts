import { IsEnum, IsOptional } from 'class-validator';
import { ServiceType } from '../commission.constants';

export class ListCommissionRulesQueryDto {
  @IsOptional()
  @IsEnum(ServiceType)
  serviceType?: ServiceType;
}
