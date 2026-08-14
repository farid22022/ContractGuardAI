import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/types/authenticated-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { DashboardService } from './dashboard.service';

@Controller('dashboard')
@UseGuards(JwtAuthGuard)
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('summary')
  summary(@CurrentUser() user: AuthenticatedUser) {
    return this.dashboard.summary(user.id);
  }

  @Get('recent-analyses')
  recentAnalyses(@CurrentUser() user: AuthenticatedUser) {
    return this.dashboard.recentAnalyses(user.id);
  }

  @Get('recent-breaking-changes')
  recentBreakingChanges(@CurrentUser() user: AuthenticatedUser) {
    return this.dashboard.recentBreakingChanges(user.id);
  }

  @Get('recent-repairs')
  recentRepairs(@CurrentUser() user: AuthenticatedUser) {
    return this.dashboard.recentRepairs(user.id);
  }
}
