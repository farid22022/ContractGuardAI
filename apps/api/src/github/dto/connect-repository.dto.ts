import { RepositoryRole } from '@prisma/client';
import { IsEnum, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';

export class ConnectRepositoryDto {
  @IsString()
  projectId!: string;

  @IsEnum(RepositoryRole)
  role!: RepositoryRole;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  contractPath?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  sourceDirectory?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  packageManager?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  baseBranch?: string;

  @IsOptional()
  @IsObject()
  validationConfig?: Record<string, unknown>;
}
