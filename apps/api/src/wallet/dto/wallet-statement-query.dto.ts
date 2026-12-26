import { IsDateString, Matches } from 'class-validator';

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export class WalletStatementQueryDto {
  @IsDateString()
  @Matches(DATE_ONLY_PATTERN, { message: 'from must use YYYY-MM-DD format' })
  from!: string;

  @IsDateString()
  @Matches(DATE_ONLY_PATTERN, { message: 'to must use YYYY-MM-DD format' })
  to!: string;
}
