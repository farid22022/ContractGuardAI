import { ConsumerLanguage, ConsumerType, PackageManager } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEnum, IsNotEmpty, IsOptional, IsString, IsUrl, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class UpdateConsumerDto {
  @Transform(trim)
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsEnum(ConsumerType)
  type?: ConsumerType;

  @Transform(trim)
  @IsOptional()
  @IsUrl({ require_protocol: true })
  @MaxLength(500)
  repositoryUrl?: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  localPath?: string;

  @IsOptional()
  @IsEnum(ConsumerLanguage)
  language?: ConsumerLanguage;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(120)
  framework?: string;

  @IsOptional()
  @IsEnum(PackageManager)
  packageManager?: PackageManager;
}
