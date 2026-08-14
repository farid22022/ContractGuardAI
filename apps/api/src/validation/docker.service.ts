import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { spawn } from 'child_process';
import { sanitizeLog, summarizeCommand } from './log-utils';
import { MockDockerService } from './mock-docker.service';
import {
  CommandResult,
  CreatedContainer,
  DockerCommand,
  DockerStatus
} from './validation.types';

@Injectable()
export class DockerService {
  constructor(
    private readonly config: ConfigService,
    private readonly mockDocker: MockDockerService
  ) {}

  async status(): Promise<DockerStatus> {
    if (this.mockDocker.enabled) {
      return this.mockDocker.status();
    }

    const result = await spawnCollect('docker', ['version', '--format', '{{.Server.Version}}'], 5000);
    if (result.exitCode !== 0) {
      return {
        available: false,
        version: null,
        reason: 'Docker is unavailable.',
        mocked: false
      };
    }
    return {
      available: true,
      version: result.stdout.trim() || 'unknown',
      reason: null,
      mocked: false
    };
  }

  async createContainer(input: {
    repairRunId: string;
    repairPath: string;
  }): Promise<CreatedContainer> {
    if (this.mockDocker.enabled) {
      return this.mockDocker.createContainer(input.repairRunId);
    }

    const image = this.config.get<string>('VALIDATION_DOCKER_IMAGE') ?? 'contractguard-validator:node20';
    const memory = this.config.get<string>('VALIDATION_MEMORY_LIMIT') ?? '1g';
    const cpus = this.config.get<string>('VALIDATION_CPU_LIMIT') ?? '1';
    const pids = this.config.get<string>('VALIDATION_PIDS_LIMIT') ?? '256';
    const allowNetwork = readBoolean(this.config.get<string>('VALIDATION_ALLOW_INSTALL_NETWORK'), false);
    const name = `contractguard-${input.repairRunId.slice(0, 12)}`;

    const args = [
      'create',
      '--name',
      name,
      '--label',
      'contractguard=true',
      '--label',
      `repairRunId=${input.repairRunId}`,
      '--workdir',
      '/workspace/repair',
      '--memory',
      memory,
      '--cpus',
      cpus,
      '--pids-limit',
      pids,
      '--network',
      allowNetwork ? 'bridge' : 'none',
      '--user',
      'node',
      '-v',
      `${input.repairPath}:/workspace/repair:rw`,
      image,
      'sleep',
      '900'
    ];

    const create = await spawnCollect('docker', args, 30000);
    if (create.exitCode !== 0) {
      throw new Error(create.stderr || create.stdout || 'Docker container could not be created.');
    }
    const containerId = create.stdout.trim();
    const start = await spawnCollect('docker', ['start', containerId], 30000);
    if (start.exitCode !== 0) {
      throw new Error(start.stderr || start.stdout || 'Docker container could not be started.');
    }
    return {
      id: containerId,
      mocked: false
    };
  }

  async runCommand(containerId: string, command: DockerCommand): Promise<CommandResult> {
    if (this.mockDocker.enabled) {
      return this.mockDocker.runCommand(command);
    }

    const result = await spawnCollect(
      'docker',
      ['exec', containerId, command.command, ...command.args],
      Math.min(command.timeoutMs, 300000)
    );
    const status = result.timedOut ? 'TIMEOUT' : result.exitCode === 0 ? 'PASSED' : 'FAILED';
    return {
      status,
      exitCode: result.timedOut ? null : result.exitCode,
      stdout: result.stdout,
      stderr: result.stderr,
      durationMs: result.durationMs,
      summary: summarizeCommand(command.kind, status, result.timedOut ? null : result.exitCode)
    };
  }

  async removeContainer(containerId: string | null) {
    if (!containerId) {
      return;
    }
    if (this.mockDocker.enabled) {
      await this.mockDocker.removeContainer();
      return;
    }
    await spawnCollect('docker', ['rm', '-f', containerId], 30000).catch(() => undefined);
  }

  async cleanupOrphans(activeRepairRunIds: string[]) {
    if (this.mockDocker.enabled) {
      return;
    }
    const list = await spawnCollect(
      'docker',
      ['ps', '-aq', '--filter', 'label=contractguard=true', '--format', '{{.ID}} {{.Label "repairRunId"}}'],
      5000
    ).catch(() => null);
    if (!list || list.exitCode !== 0) {
      return;
    }
    for (const line of list.stdout.split(/\r?\n/)) {
      const [containerId, repairRunId] = line.trim().split(/\s+/);
      if (containerId && repairRunId && !activeRepairRunIds.includes(repairRunId)) {
        await this.removeContainer(containerId);
      }
    }
  }
}

async function spawnCollect(command: string, args: string[], timeoutMs: number) {
  const started = Date.now();
  return new Promise<{
    exitCode: number;
    stdout: string;
    stderr: string;
    durationMs: number;
    timedOut: boolean;
  }>((resolvePromise) => {
    const child = spawn(command, args, {
      windowsHide: true
    });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, timeoutMs);
    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on('error', (error) => {
      clearTimeout(timeout);
      resolvePromise({
        exitCode: 1,
        stdout: '',
        stderr: error.message,
        durationMs: Date.now() - started,
        timedOut
      });
    });
    child.on('close', (code) => {
      clearTimeout(timeout);
      const maxLogSize = readInteger(process.env.MAX_LOG_SIZE, 5 * 1024 * 1024);
      resolvePromise({
        exitCode: timedOut ? 124 : code ?? 1,
        stdout: sanitizeLog(stdout, maxLogSize),
        stderr: sanitizeLog(stderr, maxLogSize),
        durationMs: Date.now() - started,
        timedOut
      });
    });
  });
}

function readBoolean(value: string | undefined, fallback: boolean) {
  if (value === undefined) {
    return fallback;
  }
  return value === '1' || value.toLowerCase() === 'true';
}

function readInteger(value: string | undefined, fallback: number) {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}
