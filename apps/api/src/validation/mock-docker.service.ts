import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DockerCommand, CommandResult, DockerStatus } from './validation.types';

@Injectable()
export class MockDockerService {
  constructor(private readonly config: ConfigService) {}

  get enabled() {
    return this.config.get<string>('VALIDATION_MOCK_DOCKER') === '1' || this.config.get<string>('NODE_ENV') === 'test';
  }

  status(): DockerStatus {
    const mode = this.config.get<string>('VALIDATION_MOCK_MODE');
    if (mode === 'docker-unavailable') {
      return {
        available: false,
        version: null,
        reason: 'Docker is unavailable.',
        mocked: true
      };
    }
    return {
      available: true,
      version: 'mock-docker-25.0',
      reason: null,
      mocked: true
    };
  }

  async createContainer(repairRunId: string) {
    return {
      id: `mock-container-${repairRunId.slice(0, 8)}`,
      mocked: true
    };
  }

  async runCommand(command: DockerCommand): Promise<CommandResult> {
    const mode = this.config.get<string>('VALIDATION_MOCK_MODE');
    if (mode === 'timeout' && command.kind === 'TEST') {
      return result('TIMEOUT', null, '', 'Mock validation command timed out.', 1, `${command.kind} timed out.`);
    }
    if (mode === 'test-failure' && command.kind === 'TEST') {
      return result('FAILED', 1, '1 failed, 3 passed', '', 12, 'Tests failed.');
    }
    if (mode === 'build-failure' && command.kind === 'BUILD') {
      return result('FAILED', 1, '', 'TypeScript build failed.', 10, 'Build failed.');
    }
    if (mode === 'contract-failure' && command.kind === 'CONTRACT_TEST') {
      return result('FAILED', 1, '', 'Contract assertion failed.', 5, 'Contract validation failed.');
    }

    return result('PASSED', 0, `${command.display}\nMock stage passed.`, '', 5, `${command.kind} passed.`);
  }

  async removeContainer() {
    return;
  }
}

function result(
  status: CommandResult['status'],
  exitCode: number | null,
  stdout: string,
  stderr: string,
  durationMs: number,
  summary: string
): CommandResult {
  return {
    status,
    exitCode,
    stdout,
    stderr,
    durationMs,
    summary
  };
}
