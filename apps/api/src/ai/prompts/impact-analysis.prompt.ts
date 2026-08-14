import { AgentTaskType } from '@prisma/client';
import { AgentContext, AiPrompt } from '../ai.types';
import { contextData, SYSTEM_PROMPT } from './prompt-utils';

export function buildImpactAnalysisPrompt(context: AgentContext): AiPrompt {
  return {
    taskType: AgentTaskType.IMPACT_ANALYSIS,
    messages: [
      SYSTEM_PROMPT,
      {
        role: 'user',
        content: [
          'The deterministic OpenAPI analyzer found the contract change below.',
          'The deterministic TypeScript scanner found the consumer usage below.',
          'You are explaining this already detected compatibility issue.',
          'Do not invent contract changes. Use only supplied evidence. Do not modify code.',
          contextData(context),
          'Return JSON with this schema:',
          JSON.stringify({
            summary: 'string',
            explanation: 'string',
            evidence: ['string'],
            runtimeImpact: 'string',
            confidence: 'HIGH | MEDIUM | LOW'
          }, null, 2)
        ].join('\n')
      }
    ]
  };
}
