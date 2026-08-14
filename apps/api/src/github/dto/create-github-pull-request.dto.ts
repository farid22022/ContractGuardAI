import { IsOptional, IsString } from 'class-validator';

export class CreateGitHubPullRequestDto {
  @IsOptional()
  @IsString()
  repairRunId?: string;

  @IsOptional()
  @IsString()
  analysisId?: string;

  @IsOptional()
  @IsString()
  repairProposalId?: string;
}
