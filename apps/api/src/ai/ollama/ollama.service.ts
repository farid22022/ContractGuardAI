import { Injectable } from '@nestjs/common';
import { AiGenerationResult, AiStatusResponse } from '../ai.types';
import { MockOllamaClient } from './mock-ollama.client';
import { OllamaClient } from './ollama.client';
import { OllamaGenerateOptions } from './ollama.types';

@Injectable()
export class OllamaService {
  constructor(
    private readonly client: OllamaClient,
    private readonly mockClient: MockOllamaClient
  ) {}

  status(): Promise<AiStatusResponse> {
    if (this.mockClient.enabled) {
      return this.mockClient.status();
    }
    return this.client.status();
  }

  generate(options: OllamaGenerateOptions): Promise<AiGenerationResult> {
    if (this.mockClient.enabled) {
      return this.mockClient.generate(options);
    }
    return this.client.generate(options);
  }

  get model() {
    return this.client.model;
  }

  get baseUrl() {
    return this.client.baseUrl;
  }

  get temperature() {
    return this.client.temperature;
  }
}
