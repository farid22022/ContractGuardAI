import { AgentTaskType } from '@prisma/client';
import { AgentContext, AiPrompt } from '../ai.types';
import { ImpactAnalysisOutput } from '../validation/ai-output-validator';
import { contextData, SYSTEM_PROMPT } from './prompt-utils';

export function buildRepairPlanningPrompt(
  context: AgentContext,
  impactAnalysis: ImpactAnalysisOutput
): AiPrompt {
  return {
    taskType: AgentTaskType.REPAIR_PLANNING,
    messages: [
      SYSTEM_PROMPT,
      {
        role: 'user',
        content: [
          'The contract change and consumer impact were already detected by deterministic analyzers.',
          'Plan the smallest safe repair for this already detected compatibility issue.',
          'Prefer local, minimal edits. Do not rewrite unrelated code.',
          contextData(context),
          '<IMPACT_ANALYSIS>',
          JSON.stringify(impactAnalysis, null, 2),
          '</IMPACT_ANALYSIS>',
          'Question: What is the smallest safe repair?',
          'Return JSON with this schema:',
          JSON.stringify({
            strategy: 'string',
            steps: ['string'],
            affectedFiles: ['string'],
            risks: ['string'],
            confidence: 'HIGH | MEDIUM | LOW'
          }, null, 2)
        ].join('\n')
      }
    ]
  };
}
