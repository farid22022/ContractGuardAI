import { IsBoolean, IsOptional } from 'class-validator';

export class AnalyzeImpactDto {
  @IsOptional()
  @IsBoolean()
  runAgain?: boolean;
}
