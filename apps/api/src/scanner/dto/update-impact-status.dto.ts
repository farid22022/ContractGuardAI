import { ImpactStatus } from '@prisma/client';
import { IsEnum } from 'class-validator';

export class UpdateImpactStatusDto {
  @IsEnum(ImpactStatus)
  status!: ImpactStatus;
}
