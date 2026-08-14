import { AgentTaskType } from '@prisma/client';
import { AgentContext, AiPrompt } from '../ai.types';
import { SYSTEM_PROMPT, contextData } from './prompt-utils';

export function buildValidationAnalysisPrompt(
  context: AgentContext,
  validationFeedback: string
): AiPrompt {
  return {
    taskType: AgentTaskType.VALIDATION_ANALYSIS,
    messages: [
      SYSTEM_PROMPT,
      {
        role: 'user',
        content: [
          'Prepare a future validation analysis. Do not execute commands and do not claim validation has passed.',
          contextData(context),
          '<VALIDATION_FEEDBACK>',
          validationFeedback,
          '</VALIDATION_FEEDBACK>',
          'Return JSON with a summary, likelyCause, and nextSteps array.'
        ].join('\n')
      }
    ]
  };
}
