import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';
import { ServiceAmountDto } from './service-amount.dto';

const trimIfString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class RechargeDto extends ServiceAmountDto {
  @Transform(trimIfString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  operator!: string;

  @Transform(trimIfString)
  @IsString()
  @Matches(/^[6-9]\d{9}$/, {
    message: 'phoneNumber must be a valid 10-digit Indian mobile number',
  })
  phoneNumber!: string;
}
