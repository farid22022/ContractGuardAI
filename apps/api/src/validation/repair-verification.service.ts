import { Injectable } from '@nestjs/common';
import {
  RepairImpactResolution,
  RepairVerificationStatus,
  ValidationOverallStatus,
  ValidationRunStatus
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ValidationPolicy } from './validation.types';

type StageMap = {
  typecheck: ValidationRunStatus;
  lint: ValidationRunStatus;
  test: ValidationRunStatus;
  build: ValidationRunStatus;
  contract: ValidationRunStatus;
  pact: ValidationRunStatus;
  postScanResolved: boolean;
};

@Injectable()
export class RepairVerificationService {
  constructor(private readonly prisma: PrismaService) {}

  async finalize(input: {
    repairRunId: string;
    policy: ValidationPolicy;
    stages: StageMap;
    impactId: string;
  }) {
    const verification = evaluate(input.policy, input.stages);
    await this.prisma.validationResult.upsert({
      where: { repairRunId: input.repairRunId },
      update: {
        overallStatus: verification.overallStatus,
        buildStatus: input.stages.build,
        testStatus: input.stages.test,
        contractStatus: input.stages.contract,
        typecheckStatus: input.stages.typecheck,
        lintStatus: input.stages.lint,
        pactStatus: input.stages.pact,
        summary: verification.summary,
        score: verification.score
      },
      create: {
        repairRunId: input.repairRunId,
        overallStatus: verification.overallStatus,
        buildStatus: input.stages.build,
        testStatus: input.stages.test,
        contractStatus: input.stages.contract,
        typecheckStatus: input.stages.typecheck,
        lintStatus: input.stages.lint,
        pactStatus: input.stages.pact,
        summary: verification.summary,
        score: verification.score
      }
    });
    await this.prisma.repairVerification.upsert({
      where: { repairRunId: input.repairRunId },
      update: {
        status: verification.status,
        score: verification.score,
        summary: verification.summary,
        requiredChecks: verification.requiredChecks
      },
      create: {
        repairRunId: input.repairRunId,
        status: verification.status,
        score: verification.score,
        summary: verification.summary,
        requiredChecks: verification.requiredChecks
      }
    });
    await this.prisma.repairImpactResult.upsert({
      where: { repairRunId: input.repairRunId },
      update: {
        originalImpactId: input.impactId,
        status: input.stages.postScanResolved ? RepairImpactResolution.RESOLVED : RepairImpactResolution.AFFECTED,
        affectedBefore: true,
        affectedAfter: !input.stages.postScanResolved,
        summary: input.stages.postScanResolved
          ? 'Original impact was resolved in the repaired workspace.'
          : 'Original impact remains in the repaired workspace.'
      },
      create: {
        repairRunId: input.repairRunId,
        originalImpactId: input.impactId,
        status: input.stages.postScanResolved ? RepairImpactResolution.RESOLVED : RepairImpactResolution.AFFECTED,
        affectedBefore: true,
        affectedAfter: !input.stages.postScanResolved,
        summary: input.stages.postScanResolved
          ? 'Original impact was resolved in the repaired workspace.'
          : 'Original impact remains in the repaired workspace.'
      }
    });

    return verification;
  }
}

function evaluate(policy: ValidationPolicy, stages: StageMap) {
  const checks = [
    { name: 'typecheck', required: policy.requireTypecheck, status: stages.typecheck },
    { name: 'tests', required: policy.requireTests, status: stages.test },
    { name: 'build', required: policy.requireBuild, status: stages.build },
    { name: 'contract', required: policy.requireContractTests, status: stages.contract },
    { name: 'pact', required: policy.requirePact, status: stages.pact }
  ];
  const enabled = checks.filter((check) => check.required || check.status !== ValidationRunStatus.SKIPPED);
  const denominator = Math.max(1, enabled.length);
  const passed = enabled.filter((check) => check.status === ValidationRunStatus.PASSED).length;
  const score = Math.round((passed / denominator) * 100);
  const failedRequired = checks.some((check) => check.required && check.status !== ValidationRunStatus.PASSED);
  const anyFailed = checks.some((check) => check.status === ValidationRunStatus.FAILED || check.status === ValidationRunStatus.TIMEOUT);

  if (!stages.postScanResolved) {
    return {
      status: RepairVerificationStatus.FAILED,
      overallStatus: ValidationOverallStatus.FAILED,
      score,
      summary: 'The approved repair did not resolve the detected contract incompatibility.',
      requiredChecks: requirementJson(policy, checks)
    };
  }

  if (failedRequired || anyFailed) {
    return {
      status: RepairVerificationStatus.FAILED,
      overallStatus: ValidationOverallStatus.FAILED,
      score,
      summary: 'Repair validation failed. Review the failed validation stages.',
      requiredChecks: requirementJson(policy, checks)
    };
  }

  const skippedOptional = checks.some(
    (check) => !check.required && check.name === 'tests' && check.status === ValidationRunStatus.SKIPPED
  );
  if (skippedOptional) {
    return {
      status: RepairVerificationStatus.PARTIALLY_VERIFIED,
      overallStatus: ValidationOverallStatus.PARTIAL,
      score,
      summary: 'Repair passed required checks, but some optional validation stages were skipped.',
      requiredChecks: requirementJson(policy, checks)
    };
  }

  return {
    status: RepairVerificationStatus.VERIFIED,
    overallStatus: ValidationOverallStatus.PASSED,
    score,
    summary: 'Repair verified.',
    requiredChecks: requirementJson(policy, checks)
  };
}

function requirementJson(
  policy: ValidationPolicy,
  checks: Array<{ name: string; required: boolean; status: ValidationRunStatus }>
) {
  return {
    requireTypecheck: policy.requireTypecheck,
    requireTests: policy.requireTests,
    requireBuild: policy.requireBuild,
    requireContractTests: policy.requireContractTests,
    requirePact: policy.requirePact,
    checks
  };
}
