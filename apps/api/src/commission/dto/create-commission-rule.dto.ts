import { IsBoolean, IsEnum, IsObject, IsOptional } from 'class-validator';
import { CommissionType, ServiceType } from '../commission.constants';

export class CreateCommissionRuleDto {
  @IsEnum(ServiceType)
  serviceType!: ServiceType;

  @IsEnum(CommissionType)
  type!: CommissionType;

  @IsObject()
  value!: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
