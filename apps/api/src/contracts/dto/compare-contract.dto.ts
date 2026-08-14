import { IsString } from 'class-validator';

export class CompareContractDto {
  @IsString()
  oldVersionId!: string;

  @IsString()
  newVersionId!: string;
}
