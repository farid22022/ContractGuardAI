import { AgentTaskType } from '@prisma/client';
import { AgentContext, AiPrompt } from '../ai.types';
import {
  ImpactAnalysisOutput,
  PatchProposalOutput,
  RepairPlanOutput
} from '../validation/ai-output-validator';
import { contextData, SYSTEM_PROMPT } from './prompt-utils';

export function buildTestGenerationPrompt(
  context: AgentContext,
  impactAnalysis: ImpactAnalysisOutput,
  repairPlan: RepairPlanOutput,
  patchProposal: PatchProposalOutput
): AiPrompt {
  return {
    taskType: AgentTaskType.TEST_PROPOSAL,
    messages: [
      SYSTEM_PROMPT,
      {
        role: 'user',
        content: [
          'The contract change, consumer impact, repair plan, and patch proposal were already supplied.',
          'Generate focused tests that verify this repair. Do not invent the project test framework.',
          'If the framework is unknown, use framework "UNKNOWN" and keep the test proposal illustrative.',
          'Tests must target the identified contract dependency.',
          contextData(context),
          '<IMPACT_ANALYSIS>',
          JSON.stringify(impactAnalysis, null, 2),
          '</IMPACT_ANALYSIS>',
          '<REPAIR_PLAN>',
          JSON.stringify(repairPlan, null, 2),
          '</REPAIR_PLAN>',
          '<PATCH_PROPOSAL>',
          JSON.stringify(patchProposal, null, 2),
          '</PATCH_PROPOSAL>',
          'Question: Generate focused tests for this repair.',
          'Return JSON with this schema:',
          JSON.stringify({
            framework: 'string',
            tests: [
              {
                filePath: 'string',
                testCode: 'string',
                reason: 'string'
              }
            ]
          }, null, 2)
        ].join('\n')
      }
    ]
  };
}
