import { IsBoolean, IsEnum, IsObject, IsOptional } from 'class-validator';
import { CommissionType } from '../commission.constants';

export class UpdateCommissionRuleDto {
  @IsOptional()
  @IsEnum(CommissionType)
  type?: CommissionType;

  @IsOptional()
  @IsObject()
  value?: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
