import { Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/types/authenticated-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ValidationService } from './validation.service';

@Controller()
@UseGuards(JwtAuthGuard)
export class ValidationController {
  constructor(private readonly validationService: ValidationService) {}

  @Get('validation/docker/status')
  dockerStatus() {
    return this.validationService.dockerStatus();
  }

  @Post('repair-proposals/:id/validate')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  startValidation(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.validationService.startValidation(user.id, user.id, id);
  }

  @Post('repairs/:id/validate')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  startRepairValidation(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.validationService.startValidation(user.id, user.id, id);
  }

  @Get('repair-proposals/:id/repair-runs')
  findProposalRuns(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Query() query: { limit?: string; offset?: string }
  ) {
    return this.validationService.findProposalRuns(user.id, id, query);
  }

  @Get('repair-runs')
  findRuns(@CurrentUser() user: AuthenticatedUser, @Query() query: { limit?: string; offset?: string }) {
    return this.validationService.findRuns(user.id, query);
  }

  @Get('projects/:projectId/repair-runs')
  findProjectRuns(
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId') projectId: string,
    @Query() query: { limit?: string; offset?: string }
  ) {
    return this.validationService.findProjectRuns(user.id, projectId, query);
  }

  @Get('repair-runs/:id')
  findRun(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.validationService.findRun(user.id, id);
  }

  @Get('repair-runs/:id/report')
  report(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.validationService.report(user.id, id);
  }

  @Post('repair-runs/:id/cancel')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  cancel(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.validationService.cancel(user.id, id);
  }
}
