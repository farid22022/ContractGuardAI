import { IsOptional, IsString, MaxLength } from 'class-validator';

export class ConnectGitHubDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  installationId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  username?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  githubUserId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  accessToken?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  tokenExpiresAt?: string;
}
