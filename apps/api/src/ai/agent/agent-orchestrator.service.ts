import { Injectable } from '@nestjs/common';
import { AgentStateService } from './agent-state.service';
import { ContractAgentService } from './contract-agent.service';

@Injectable()
export class AgentOrchestratorService {
  constructor(
    private readonly state: AgentStateService,
    private readonly agent: ContractAgentService
  ) {}

  activeRunForImpact(impactId: string) {
    return this.state.activeRunForImpact(impactId);
  }

  enqueue(ownerId: string, userId: string, aiRunId: string, impactId: string) {
    this.state.markActive(impactId, aiRunId);
    void this.state.enqueue(async () => {
      try {
        await this.agent.execute(ownerId, userId, aiRunId);
      } finally {
        this.state.clearActive(impactId, aiRunId);
      }
    });
  }
}
