import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';
import { MAX_SERVICE_AMOUNT_IN_PAISE } from '../wallet.constants';

export class ServiceAmountDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_SERVICE_AMOUNT_IN_PAISE)
  amountInPaise!: number;
}
