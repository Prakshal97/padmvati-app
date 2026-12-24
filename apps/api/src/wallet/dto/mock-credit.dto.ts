import { IsInt, Max, Min } from 'class-validator';
import { MAX_MOCK_CREDIT_IN_PAISE } from '../wallet.constants';

export class MockCreditDto {
  @IsInt()
  @Min(1)
  @Max(MAX_MOCK_CREDIT_IN_PAISE)
  amountInPaise!: number;
}
