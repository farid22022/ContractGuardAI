import { IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateContractDto {
  @IsString()
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  providerId!: string;

  @IsOptional()
  @IsString()
  specification?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  versionLabel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  fileName?: string;
}
