import { Type } from 'class-transformer';
import { IsDefined, IsEnum, IsInt, Max, Min, ValidateIf } from 'class-validator';
import { MAX_SERVICE_AMOUNT_IN_PAISE } from '../wallet.constants';

export const AepsOperation = {
  WITHDRAWAL: 'WITHDRAWAL',
  BALANCE_ENQUIRY: 'BALANCE_ENQUIRY',
  MINI_STATEMENT: 'MINI_STATEMENT',
} as const;

export type AepsOperation = (typeof AepsOperation)[keyof typeof AepsOperation];

export class AepsDto {
  @IsEnum(AepsOperation)
  operation!: AepsOperation;

  @ValidateIf((dto: AepsDto) => dto.operation === AepsOperation.WITHDRAWAL)
  @IsDefined()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_SERVICE_AMOUNT_IN_PAISE)
  amountInPaise?: number;
}
