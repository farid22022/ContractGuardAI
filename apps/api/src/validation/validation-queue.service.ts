import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

type QueueItem = {
  id: string;
  run: () => Promise<void>;
};

@Injectable()
export class ValidationQueueService {
  private readonly queue: QueueItem[] = [];
  private active = 0;

  constructor(private readonly config: ConfigService) {}

  enqueue(id: string, run: () => Promise<void>) {
    this.queue.push({ id, run });
    this.drain();
  }

  cancel(id: string) {
    const index = this.queue.findIndex((item) => item.id === id);
    if (index >= 0) {
      this.queue.splice(index, 1);
      return true;
    }
    return false;
  }

  isQueued(id: string) {
    return this.queue.some((item) => item.id === id);
  }

  snapshot() {
    return {
      queued: this.queue.length,
      active: this.active,
      concurrency: readInteger(this.config.get<string>('MAX_CONCURRENT_VALIDATIONS'), 1)
    };
  }

  private drain() {
    const max = readInteger(this.config.get<string>('MAX_CONCURRENT_VALIDATIONS'), 1);
    while (this.active < max && this.queue.length > 0) {
      const item = this.queue.shift();
      if (!item) {
        return;
      }
      this.active += 1;
      void item.run().finally(() => {
        this.active -= 1;
        this.drain();
      });
    }
  }
}

function readInteger(value: string | undefined, fallback: number) {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}
