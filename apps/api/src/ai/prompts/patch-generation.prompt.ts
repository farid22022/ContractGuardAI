import { AgentTaskType } from '@prisma/client';
import { AgentContext, AiPrompt } from '../ai.types';
import {
  ImpactAnalysisOutput,
  RepairPlanOutput
} from '../validation/ai-output-validator';
import { contextData, SYSTEM_PROMPT } from './prompt-utils';

export function buildPatchGenerationPrompt(
  context: AgentContext,
  impactAnalysis: ImpactAnalysisOutput,
  repairPlan: RepairPlanOutput
): AiPrompt {
  return {
    taskType: AgentTaskType.PATCH_PROPOSAL,
    messages: [
      SYSTEM_PROMPT,
      {
        role: 'user',
        content: [
          'The contract change, consumer impact, and repair plan were already supplied.',
          'Generate a minimal unified diff for the repair plan.',
          'Only modify files supplied in the context. Do not generate a full replacement file unless absolutely necessary.',
          'Patch paths must be relative and must not contain path traversal.',
          contextData(context),
          '<IMPACT_ANALYSIS>',
          JSON.stringify(impactAnalysis, null, 2),
          '</IMPACT_ANALYSIS>',
          '<REPAIR_PLAN>',
          JSON.stringify(repairPlan, null, 2),
          '</REPAIR_PLAN>',
          'Question: Generate a minimal unified diff.',
          'Return JSON with this schema:',
          JSON.stringify({
            summary: 'string',
            files: [
              {
                path: 'string',
                diff: 'string'
              }
            ],
            confidence: 'HIGH | MEDIUM | LOW',
            risk: 'LOW | MEDIUM | HIGH'
          }, null, 2)
        ].join('\n')
      }
    ]
  };
}
