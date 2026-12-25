import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Matches } from 'class-validator';
import { ServiceAmountDto } from './service-amount.dto';

const trimIfString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class DmtDto extends ServiceAmountDto {
  @Transform(trimIfString)
  @IsString()
  @Matches(/^\d{9,18}$/, {
    message: 'beneficiaryAccountNumber must contain 9 to 18 digits',
  })
  beneficiaryAccountNumber!: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @IsNotEmpty()
  @Matches(/^[A-Z]{4}0[A-Z0-9]{6}$/, {
    message: 'beneficiaryIfsc must be a valid IFSC code',
  })
  beneficiaryIfsc!: string;
}
