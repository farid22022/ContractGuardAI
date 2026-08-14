import { IsOptional, IsString, MaxLength } from 'class-validator';

export class ValidateSpecificationDto {
  @IsString()
  specification!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  fileName?: string;
}
