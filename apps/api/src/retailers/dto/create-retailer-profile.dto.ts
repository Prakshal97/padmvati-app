import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

const trimIfString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreateRetailerProfileDto {
  @Transform(trimIfString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  shopName!: string;

  @Transform(trimIfString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  address!: string;
}
