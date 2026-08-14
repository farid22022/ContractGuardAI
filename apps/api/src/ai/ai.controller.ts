import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/types/authenticated-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { createDtoValidationPipe } from '../common/pipes/dto-validation.pipe';
import { AiService } from './ai.service';
import { AnalyzeImpactDto } from './dto/analyze-impact.dto';
import { RejectRepairProposalDto } from './dto/reject-repair-proposal.dto';

@Controller()
@UseGuards(JwtAuthGuard)
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Get('ai/status')
  status() {
    return this.aiService.status();
  }

  @Get('ai/summary')
  summary(@CurrentUser() user: AuthenticatedUser) {
    return this.aiService.summary(user.id);
  }

  @Post('impacts/:impactId/ai-analyze')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  analyzeImpact(
    @CurrentUser() user: AuthenticatedUser,
    @Param('impactId') impactId: string,
    @Body(createDtoValidationPipe(AnalyzeImpactDto)) dto: AnalyzeImpactDto
  ) {
    return this.aiService.analyzeImpact(user.id, impactId, dto.runAgain ?? false);
  }

  @Get('ai-runs/:id')
  findRun(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.aiService.findRun(user.id, id);
  }

  @Get('impacts/:impactId/ai-runs')
  findImpactRuns(
    @CurrentUser() user: AuthenticatedUser,
    @Param('impactId') impactId: string,
    @Query() query: { limit?: string; offset?: string }
  ) {
    return this.aiService.findImpactRuns(user.id, impactId, query);
  }

  @Get('repair-proposals')
  findRepairProposals(@CurrentUser() user: AuthenticatedUser, @Query() query: { limit?: string; offset?: string }) {
    return this.aiService.findRepairProposals(user.id, query);
  }

  @Get('repair-proposals/:id')
  findRepairProposal(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.aiService.findRepairProposal(user.id, id);
  }

  @Get('repairs/:id')
  findRepair(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.aiService.findRepairProposal(user.id, id);
  }

  @Post('repair-proposals/:id/approve')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  approveProposal(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.aiService.approveProposal(user.id, id);
  }

  @Post('repairs/:id/approve')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  approveRepair(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.aiService.approveProposal(user.id, id);
  }

  @Post('repair-proposals/:id/reject')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  rejectProposal(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(createDtoValidationPipe(RejectRepairProposalDto)) dto: RejectRepairProposalDto
  ) {
    return this.aiService.rejectProposal(user.id, id, dto.reason);
  }

  @Post('repairs/:id/reject')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  rejectRepair(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(createDtoValidationPipe(RejectRepairProposalDto)) dto: RejectRepairProposalDto
  ) {
    return this.aiService.rejectProposal(user.id, id, dto.reason);
  }

  @Get('repair-proposals/:id/tests')
  findRepairProposalTests(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.aiService.findRepairProposalTests(user.id, id);
  }
}
