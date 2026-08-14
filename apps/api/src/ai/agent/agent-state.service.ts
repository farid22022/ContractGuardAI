import { Injectable } from '@nestjs/common';

@Injectable()
export class AgentStateService {
  private readonly activeRunsByImpact = new Map<string, string>();
  private queue: Promise<void> = Promise.resolve();

  activeRunForImpact(impactId: string) {
    return this.activeRunsByImpact.get(impactId) ?? null;
  }

  markActive(impactId: string, aiRunId: string) {
    this.activeRunsByImpact.set(impactId, aiRunId);
  }

  clearActive(impactId: string, aiRunId: string) {
    if (this.activeRunsByImpact.get(impactId) === aiRunId) {
      this.activeRunsByImpact.delete(impactId);
    }
  }

  enqueue(work: () => Promise<void>) {
    this.queue = this.queue.then(work, work).catch(() => undefined);
    return this.queue;
  }
}
