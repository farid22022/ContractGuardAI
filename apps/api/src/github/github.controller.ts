import { BadRequestException, Body, Controller, Delete, Get, Param, Post, Query, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Response } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/types/authenticated-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AnalyzeGitHubRepositoryDto } from './dto/analyze-github-repository.dto';
import { ConnectGitHubDto } from './dto/connect-github.dto';
import { ConnectRepositoryDto } from './dto/connect-repository.dto';
import { CreateGitHubPullRequestDto } from './dto/create-github-pull-request.dto';
import { GitHubAnalysisService } from './github-analysis.service';
import { GitHubService } from './github.service';

@Controller('github')
@UseGuards(JwtAuthGuard)
export class GitHubController {
  constructor(
    private readonly github: GitHubService,
    private readonly analysis: GitHubAnalysisService
  ) {}

  @Get('status')
  status() {
    return this.github.status();
  }

  @Get('connect-url')
  connectUrl(@CurrentUser() user: AuthenticatedUser) {
    return this.github.connectUrl(user.id);
  }

  @Get('connection')
  connection(@CurrentUser() user: AuthenticatedUser) {
    return this.github.connection(user.id);
  }

  @Post('mock/connect')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  connectMock(@CurrentUser() user: AuthenticatedUser, @Body() dto: ConnectGitHubDto) {
    return this.github.connect(user.id, dto);
  }

  @Get('callback')
  async callback(
    @CurrentUser() user: AuthenticatedUser,
    @Query('installation_id') installationId: string | undefined,
    @Query('setup_action') setupAction: string | undefined,
    @Query('state') state: string | undefined,
    @Res() response: Response
  ) {
    if (!installationId) {
      response.redirect(this.github.settingsRedirectUrl('cancelled'));
      return;
    }
    await this.github.connectInstallation(user.id, {
      installationId,
      setupAction,
      state
    });
    response.redirect(this.github.settingsRedirectUrl('connected'));
  }

  @Delete('connection')
  disconnect(@CurrentUser() user: AuthenticatedUser) {
    return this.github.disconnect(user.id);
  }

  @Post('sync')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  sync(@CurrentUser() user: AuthenticatedUser) {
    return this.github.syncRepositories(user.id);
  }

  @Get('repositories')
  repositories(@CurrentUser() user: AuthenticatedUser) {
    return this.github.repositories(user.id);
  }

  @Get('repositories/:repositoryId')
  repository(@CurrentUser() user: AuthenticatedUser, @Param('repositoryId') repositoryId: string) {
    return this.analysis.repository(user.id, repositoryId);
  }

  @Get('repositories/:repositoryId/branches')
  branches(@CurrentUser() user: AuthenticatedUser, @Param('repositoryId') repositoryId: string) {
    return this.analysis.branches(user.id, repositoryId);
  }

  @Get('repositories/:repositoryId/files')
  files(
    @CurrentUser() user: AuthenticatedUser,
    @Param('repositoryId') repositoryId: string,
    @Query('branch') branch?: string
  ) {
    return this.analysis.files(user.id, repositoryId, branch);
  }

  @Post('repositories/:repositoryId/connect')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  connectRepository(
    @CurrentUser() user: AuthenticatedUser,
    @Param('repositoryId') repositoryId: string,
    @Body() dto: ConnectRepositoryDto
  ) {
    return this.github.connectRepository(user.id, repositoryId, dto);
  }

  @Post('analyze')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  startAnalysis(@CurrentUser() user: AuthenticatedUser, @Body() dto: AnalyzeGitHubRepositoryDto) {
    return this.analysis.start(user.id, dto);
  }

  @Get('analysis')
  analyses(@CurrentUser() user: AuthenticatedUser, @Query() query: { limit?: string; offset?: string }) {
    return this.analysis.list(user.id, query);
  }

  @Get('analysis/:id/report')
  async analysisReport(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Query('format') format: string | undefined,
    @Res({ passthrough: true }) response: Response
  ) {
    const normalizedFormat = format === 'markdown' || format === 'md' ? 'markdown' : 'json';
    const report = await this.analysis.report(user.id, id, normalizedFormat);
    const extension = normalizedFormat === 'markdown' ? 'md' : 'json';
    response.setHeader('Content-Disposition', `attachment; filename="contractguard-analysis-${id}.${extension}"`);
    response.setHeader('Content-Type', normalizedFormat === 'markdown' ? 'text/markdown; charset=utf-8' : 'application/json');
    return report;
  }

  @Get('analysis/:id')
  analysisRun(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.analysis.find(user.id, id);
  }

  @Get('pull-requests')
  pullRequests(@CurrentUser() user: AuthenticatedUser, @Query() query: { limit?: string; offset?: string }) {
    return this.github.pullRequests(user.id, query);
  }

  @Post('pull-requests')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async createPullRequest(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateGitHubPullRequestDto) {
    let repairRunId = dto.repairRunId ?? null;
    if (!repairRunId && dto.analysisId) {
      repairRunId = await this.analysis.firstRepairRunForAnalysis(user.id, dto.analysisId);
    }
    if (!repairRunId) {
      throw new BadRequestException({
        code: 'REPAIR_RUN_REQUIRED',
        message: 'A validated repair run is required before ContractGuard can create a draft pull request.'
      });
    }
    return this.github.createDraftPullRequest(user.id, repairRunId);
  }

  @Get('pull-requests/:id/status')
  pullRequestStatus(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.github.pullRequestStatus(user.id, id);
  }

  @Get('pull-requests/:id')
  pullRequest(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.github.findPullRequest(user.id, id);
  }
}

@Controller()
@UseGuards(JwtAuthGuard)
export class GitHubProjectController {
  constructor(
    private readonly github: GitHubService,
    private readonly analysis: GitHubAnalysisService
  ) {}

  @Get('projects/:projectId/github')
  projectSummary(@CurrentUser() user: AuthenticatedUser, @Param('projectId') projectId: string) {
    return this.github.projectSummary(user.id, projectId);
  }

  @Post('repair-runs/:repairRunId/github/draft-pr')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  createDraftPullRequest(@CurrentUser() user: AuthenticatedUser, @Param('repairRunId') repairRunId: string) {
    return this.github.createDraftPullRequest(user.id, repairRunId);
  }

  @Get('projects/:projectId/analyses')
  projectAnalyses(
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId') projectId: string,
    @Query() query: { limit?: string; offset?: string }
  ) {
    return this.analysis.listProject(user.id, projectId, query);
  }

  @Post('projects/:projectId/analyses')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  startProjectAnalysis(
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId') projectId: string,
    @Body() dto: Omit<AnalyzeGitHubRepositoryDto, 'projectId'>
  ) {
    return this.analysis.start(user.id, { ...dto, projectId } as AnalyzeGitHubRepositoryDto);
  }

  @Get('analyses/:id')
  analysisRun(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.analysis.find(user.id, id);
  }

  @Get('analyses/:id/breaking-changes')
  analysisBreakingChanges(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Query() query: { limit?: string; offset?: string }
  ) {
    return this.analysis.breakingChanges(user.id, id, query);
  }

  @Get('analyses/:id/repairs')
  analysisRepairs(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Query() query: { limit?: string; offset?: string }
  ) {
    return this.analysis.repairs(user.id, id, query);
  }

  @Get('breaking-changes/:id')
  breakingChange(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.analysis.breakingChange(user.id, id);
  }
}
