import { Injectable, NotFoundException } from '@nestjs/common';
import { ActivityResult, NotificationType, Prisma } from '@prisma/client';
import { parsePagination, PaginationInput } from '../common/pagination';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ActivityService {
  constructor(private readonly prisma: PrismaService) {}

  notifications(userId: string, pagination?: PaginationInput) {
    const page = parsePagination(pagination, { limit: 50, max: 100 });
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: page.take,
      skip: page.skip
    });
  }

  async markNotificationRead(userId: string, id: string) {
    const notification = await this.prisma.notification.findFirst({
      where: { id, userId },
      select: { id: true }
    });
    if (!notification) {
      throw new NotFoundException({ code: 'NOTIFICATION_NOT_FOUND', message: 'Notification not found.' });
    }
    return this.prisma.notification.update({
      where: { id },
      data: { read: true, readAt: new Date() }
    });
  }

  markAllNotificationsRead(userId: string) {
    return this.prisma.notification.updateMany({
      where: { userId, read: false },
      data: { read: true, readAt: new Date() }
    });
  }

  activity(userId: string, pagination?: PaginationInput) {
    const page = parsePagination(pagination, { limit: 100, max: 200 });
    return this.prisma.activityLog.findMany({
      where: {
        OR: [
          { userId },
          { project: { ownerId: userId } }
        ]
      },
      include: {
        project: { select: { id: true, name: true } },
        user: { select: { id: true, name: true, email: true } }
      },
      orderBy: { createdAt: 'desc' },
      take: page.take,
      skip: page.skip
    });
  }

  async record(input: {
    userId?: string | null;
    projectId?: string | null;
    action: string;
    resourceType: string;
    resourceId?: string | null;
    title: string;
    message: string;
    result?: ActivityResult;
    metadata?: Record<string, unknown>;
  }) {
    return this.prisma.activityLog.create({
      data: {
        userId: input.userId ?? null,
        projectId: input.projectId ?? null,
        action: input.action,
        resourceType: input.resourceType,
        resourceId: input.resourceId ?? null,
        title: input.title,
        message: input.message,
        result: input.result ?? ActivityResult.INFO,
        metadata: input.metadata as Prisma.InputJsonValue | undefined
      }
    });
  }

  async notify(input: {
    userId: string;
    projectId?: string | null;
    type: NotificationType;
    title: string;
    message: string;
    resourceType?: string | null;
    resourceId?: string | null;
  }) {
    return this.prisma.notification.create({
      data: {
        userId: input.userId,
        projectId: input.projectId ?? null,
        type: input.type,
        title: input.title,
        message: input.message,
        resourceType: input.resourceType ?? null,
        resourceId: input.resourceId ?? null
      }
    });
  }
}
