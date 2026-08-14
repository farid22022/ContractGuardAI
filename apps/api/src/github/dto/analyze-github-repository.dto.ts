import { ArrayNotEmpty, IsArray, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';

export class AnalyzeGitHubRepositoryDto {
  @IsString()
  projectId!: string;

  @IsString()
  providerRepositoryId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  providerBranch?: string;

  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  consumerRepositoryIds!: string[];

  @IsOptional()
  @IsObject()
  consumerBranches?: Record<string, string>;
}
