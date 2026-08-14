import { Controller, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/types/authenticated-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ActivityService } from './activity.service';

@Controller()
@UseGuards(JwtAuthGuard)
export class ActivityController {
  constructor(private readonly activity: ActivityService) {}

  @Get('notifications')
  notifications(@CurrentUser() user: AuthenticatedUser, @Query() query: { limit?: string; offset?: string }) {
    return this.activity.notifications(user.id, query);
  }

  @Patch('notifications/:id/read')
  markRead(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.activity.markNotificationRead(user.id, id);
  }

  @Patch('notifications/read-all')
  markAllRead(@CurrentUser() user: AuthenticatedUser) {
    return this.activity.markAllNotificationsRead(user.id);
  }

  @Get('activity')
  activityLog(@CurrentUser() user: AuthenticatedUser, @Query() query: { limit?: string; offset?: string }) {
    return this.activity.activity(user.id, query);
  }
}
