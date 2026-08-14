import { Injectable } from '@nestjs/common';
import { PactValidationStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectDetection } from './validation.types';

@Injectable()
export class PactService {
  constructor(private readonly prisma: PrismaService) {}

  async record(input: {
    repairRunId: string;
    consumerName: string;
    providerName: string;
    project: ProjectDetection;
    status?: PactValidationStatus;
    result?: Record<string, unknown>;
  }) {
    const status = input.project.hasPact
      ? input.status ?? PactValidationStatus.SKIPPED
      : PactValidationStatus.NOT_CONFIGURED;
    const result = input.result ?? {
      reason: input.project.hasPact
        ? 'Pact is configured, but no pact:test script was run.'
        : 'Pact is not configured for this consumer.'
    };

    return this.prisma.pactValidation.upsert({
      where: { repairRunId: input.repairRunId },
      update: {
        consumerName: input.consumerName,
        providerName: input.providerName,
        status,
        result: result as Prisma.InputJsonValue
      },
      create: {
        repairRunId: input.repairRunId,
        consumerName: input.consumerName,
        providerName: input.providerName,
        status,
        result: result as Prisma.InputJsonValue
      }
    });
  }
}
