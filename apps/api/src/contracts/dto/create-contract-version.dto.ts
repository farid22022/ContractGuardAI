import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateContractVersionDto {
  @IsString()
  specification!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  versionLabel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  fileName?: string;

  @IsOptional()
  @IsBoolean()
  allowDuplicate?: boolean;
}
