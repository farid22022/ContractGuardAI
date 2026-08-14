import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import { createHash } from 'crypto';
import { readFile } from 'fs/promises';
import { existsSync } from 'fs';
import { resolve } from 'path';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { PrismaService } from '../src/prisma/prisma.service';

type CookieJar = string[];

function cookiesFrom(response: request.Response): CookieJar {
  const cookies = response.headers['set-cookie'];
  if (Array.isArray(cookies)) {
    return cookies;
  }
  return cookies ? [cookies] : [];
}

async function createApp() {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule]
  }).compile();

  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();

  return app;
}

async function register(server: Parameters<typeof request>[0], email: string, name = 'Test User') {
  const response = await request(server).post('/api/auth/register').send({
    name,
    email,
    password: 'secure-password'
  });

  return {
    body: response.body as { id: string; name: string; email: string },
    cookies: cookiesFrom(response)
  };
}

describe('ContractGuard API', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let server: Parameters<typeof request>[0];

  beforeAll(async () => {
    process.env.AI_MOCK_OLLAMA = '1';
    process.env.OLLAMA_MODEL = 'qwen2.5-coder:3b';
    app = await createApp();
    prisma = app.get(PrismaService);
    server = app.getHttpServer() as Parameters<typeof request>[0];
  });

  beforeEach(async () => {
    delete process.env.AI_MOCK_OLLAMA_MODE;
    await prisma.repairAuditLog.deleteMany();
    await prisma.repairReview.deleteMany();
    await prisma.testProposal.deleteMany();
    await prisma.repairProposal.deleteMany();
    await prisma.agentTask.deleteMany();
    await prisma.aiRun.deleteMany();
    await prisma.consumerProjectProfile.deleteMany();
    await prisma.consumerImpact.deleteMany();
    await prisma.apiUsage.deleteMany();
    await prisma.scanFile.deleteMany();
    await prisma.scan.deleteMany();
    await prisma.finding.deleteMany();
    await prisma.contractChange.deleteMany();
    await prisma.contractVersion.deleteMany();
    await prisma.contract.deleteMany();
    await prisma.consumer.deleteMany();
    await prisma.apiProvider.deleteMany();
    await prisma.project.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('supports registration, current user, logout, login, and safe duplicate handling', async () => {
    const registered = await request(server).post('/api/auth/register').send({
      name: 'Demo Developer',
      email: 'demo@example.com',
      password: 'secure-password'
    });

    expect(registered.status).toBe(201);
    expect(registered.body).toMatchObject({
      name: 'Demo Developer',
      email: 'demo@example.com'
    });
    expect(registered.body.passwordHash).toBeUndefined();
    expect(registered.headers['set-cookie']).toBeDefined();

    const storedUser = await prisma.user.findUniqueOrThrow({
      where: { email: 'demo@example.com' }
    });
    expect(storedUser.passwordHash).not.toBe('secure-password');

    const me = await request(server)
      .get('/api/auth/me')
      .set('Cookie', cookiesFrom(registered));

    expect(me.status).toBe(200);
    expect(me.body.email).toBe('demo@example.com');

    const logout = await request(server)
      .post('/api/auth/logout')
      .set('Cookie', cookiesFrom(registered));

    expect(logout.status).toBe(200);
    expect(logout.body).toEqual({ success: true });

    const loggedIn = await request(server).post('/api/auth/login').send({
      email: 'demo@example.com',
      password: 'secure-password'
    });

    expect(loggedIn.status).toBe(200);
    expect(loggedIn.headers['set-cookie']).toBeDefined();

    const invalid = await request(server).post('/api/auth/login').send({
      email: 'demo@example.com',
      password: 'wrong-password'
    });

    expect(invalid.status).toBe(401);
    expect(invalid.body).toMatchObject({
      code: 'UNAUTHORIZED',
      message: 'Invalid email or password'
    });

    const duplicate = await request(server).post('/api/auth/register').send({
      name: 'Duplicate',
      email: 'demo@example.com',
      password: 'secure-password'
    });

    expect(duplicate.status).toBe(409);
    expect(duplicate.body.passwordHash).toBeUndefined();
  });

  it('protects project CRUD with owner-only access', async () => {
    const owner = await register(server, 'owner@example.com', 'Owner');
    const other = await register(server, 'other@example.com', 'Other');

    const created = await request(server)
      .post('/api/projects')
      .set('Cookie', owner.cookies)
      .send({
        name: 'Customer Management Platform',
        description: 'Customer API and frontend'
      });

    expect(created.status).toBe(201);
    expect(created.body.name).toBe('Customer Management Platform');

    const ownerList = await request(server).get('/api/projects').set('Cookie', owner.cookies);
    expect(ownerList.status).toBe(200);
    expect(ownerList.body).toHaveLength(1);
    expect(ownerList.body[0]).toMatchObject({
      providerCount: 0,
      consumerCount: 0
    });

    const otherList = await request(server).get('/api/projects').set('Cookie', other.cookies);
    expect(otherList.status).toBe(200);
    expect(otherList.body).toHaveLength(0);

    const crossUserRead = await request(server)
      .get(`/api/projects/${created.body.id}`)
      .set('Cookie', other.cookies);
    expect(crossUserRead.status).toBe(404);

    const updated = await request(server)
      .patch(`/api/projects/${created.body.id}`)
      .set('Cookie', owner.cookies)
      .send({ description: 'Updated description' });

    expect(updated.status).toBe(200);
    expect(updated.body.description).toBe('Updated description');

    const crossUserDelete = await request(server)
      .delete(`/api/projects/${created.body.id}`)
      .set('Cookie', other.cookies);
    expect(crossUserDelete.status).toBe(404);

    const deleted = await request(server)
      .delete(`/api/projects/${created.body.id}`)
      .set('Cookie', owner.cookies);
    expect(deleted.status).toBe(200);
    expect(deleted.body).toEqual({ success: true });
  });

  it('protects provider CRUD and validates provider input', async () => {
    const owner = await register(server, 'provider-owner@example.com', 'Owner');
    const other = await register(server, 'provider-other@example.com', 'Other');

    const project = await request(server)
      .post('/api/projects')
      .set('Cookie', owner.cookies)
      .send({ name: 'Provider Project' });

    const invalid = await request(server)
      .post(`/api/projects/${project.body.id}/providers`)
      .set('Cookie', owner.cookies)
      .send({ name: 'Bad Provider', baseUrl: 'not-a-url' });
    expect(invalid.status).toBe(400);

    const created = await request(server)
      .post(`/api/projects/${project.body.id}/providers`)
      .set('Cookie', owner.cookies)
      .send({
        name: 'Customer API',
        description: 'Main customer REST API.',
        baseUrl: 'https://api.example.com'
      });

    expect(created.status).toBe(201);
    expect(created.body.baseUrl).toBe('https://api.example.com');

    const list = await request(server)
      .get(`/api/projects/${project.body.id}/providers`)
      .set('Cookie', owner.cookies);
    expect(list.body).toHaveLength(1);

    const crossUserRead = await request(server)
      .get(`/api/providers/${created.body.id}`)
      .set('Cookie', other.cookies);
    expect(crossUserRead.status).toBe(404);

    const updated = await request(server)
      .patch(`/api/providers/${created.body.id}`)
      .set('Cookie', owner.cookies)
      .send({ name: 'Customer API v2' });
    expect(updated.body.name).toBe('Customer API v2');

    const crossUserDelete = await request(server)
      .delete(`/api/providers/${created.body.id}`)
      .set('Cookie', other.cookies);
    expect(crossUserDelete.status).toBe(404);

    const deleted = await request(server)
      .delete(`/api/providers/${created.body.id}`)
      .set('Cookie', owner.cookies);
    expect(deleted.body).toEqual({ success: true });
  });

  it('protects consumer CRUD and validates consumer enums', async () => {
    const owner = await register(server, 'consumer-owner@example.com', 'Owner');
    const other = await register(server, 'consumer-other@example.com', 'Other');

    const project = await request(server)
      .post('/api/projects')
      .set('Cookie', owner.cookies)
      .send({ name: 'Consumer Project' });

    const invalid = await request(server)
      .post(`/api/projects/${project.body.id}/consumers`)
      .set('Cookie', owner.cookies)
      .send({
        name: 'Bad Consumer',
        type: 'MOBILE',
        language: 'TYPESCRIPT',
        packageManager: 'PNPM'
      });
    expect(invalid.status).toBe(400);

    const created = await request(server)
      .post(`/api/projects/${project.body.id}/consumers`)
      .set('Cookie', owner.cookies)
      .send({
        name: 'Customer Frontend',
        type: 'FRONTEND',
        language: 'TYPESCRIPT',
        framework: 'Next.js',
        packageManager: 'PNPM',
        repositoryUrl: 'https://github.com/example/customer-frontend',
        localPath: 'C:\\Projects\\customer-frontend'
      });

    expect(created.status).toBe(201);
    expect(created.body.framework).toBe('Next.js');

    const list = await request(server)
      .get(`/api/projects/${project.body.id}/consumers`)
      .set('Cookie', owner.cookies);
    expect(list.body).toHaveLength(1);

    const crossUserRead = await request(server)
      .get(`/api/consumers/${created.body.id}`)
      .set('Cookie', other.cookies);
    expect(crossUserRead.status).toBe(404);

    const updated = await request(server)
      .patch(`/api/consumers/${created.body.id}`)
      .set('Cookie', owner.cookies)
      .send({ framework: 'React' });
    expect(updated.body.framework).toBe('React');

    const crossUserDelete = await request(server)
      .delete(`/api/consumers/${created.body.id}`)
      .set('Cookie', other.cookies);
    expect(crossUserDelete.status).toBe(404);

    const deleted = await request(server)
      .delete(`/api/consumers/${created.body.id}`)
      .set('Cookie', owner.cookies);
    expect(deleted.body).toEqual({ success: true });
  });

  it('reports local AI status from the configured Ollama boundary', async () => {
    const user = await register(server, 'ai-status@example.com', 'AI Status');

    const status = await request(server).get('/api/ai/status').set('Cookie', user.cookies);

    expect(status.status).toBe(200);
    expect(status.body).toMatchObject({
      available: true,
      model: 'qwen2.5-coder:3b'
    });
  });

  it('generates a local repair proposal and approval does not modify source code', async () => {
    const owner = await register(server, 'ai-owner@example.com', 'AI Owner');
    const fixture = await createAiImpactFixture(prisma, owner.body.id);
    const originalSource = await readFile(fixture.absoluteFilePath, 'utf8');

    const started = await request(server)
      .post(`/api/impacts/${fixture.impactId}/ai-analyze`)
      .set('Cookie', owner.cookies)
      .send({});

    expect(started.status).toBe(201);
    expect(started.body.status).toBe('PENDING');

    const run = await waitForRun(server, owner.cookies, started.body.aiRunId);
    expect(run.body.status).toBe('COMPLETED');
    expect(run.body.tasks.map((task: { status: string }) => task.status)).toEqual([
      'COMPLETED',
      'COMPLETED',
      'COMPLETED',
      'COMPLETED'
    ]);

    const proposal = run.body.repairProposals[0];
    expect(proposal.status).toBe('PROPOSED');
    expect(proposal.diff).toContain('user.primaryEmail');
    expect(proposal.tests).toHaveLength(1);
    expect(proposal.originalCodeHash).toHaveLength(64);

    const approved = await request(server)
      .post(`/api/repair-proposals/${proposal.id}/approve`)
      .set('Cookie', owner.cookies)
      .send({});

    expect(approved.status).toBe(201);
    expect(approved.body.status).toBe('APPROVED');
    expect(approved.body.tests[0].status).toBe('APPROVED');
    await expect(readFile(fixture.absoluteFilePath, 'utf8')).resolves.toBe(originalSource);
  });

  it('stores unsafe AI patches as invalid and blocks approval', async () => {
    process.env.AI_MOCK_OLLAMA_MODE = 'malicious-path';
    const owner = await register(server, 'unsafe-ai@example.com', 'Unsafe AI');
    const fixture = await createAiImpactFixture(prisma, owner.body.id);

    const started = await request(server)
      .post(`/api/impacts/${fixture.impactId}/ai-analyze`)
      .set('Cookie', owner.cookies)
      .send({});
    const run = await waitForRun(server, owner.cookies, started.body.aiRunId);

    expect(run.body.status).toBe('FAILED');
    expect(run.body.repairProposals[0].status).toBe('INVALID');
    expect(run.body.repairProposals[0].validationMessage).toContain('path');

    const approval = await request(server)
      .post(`/api/repair-proposals/${run.body.repairProposals[0].id}/approve`)
      .set('Cookie', owner.cookies)
      .send({});
    expect(approval.status).toBe(400);
  });

  it('fails a run after one invalid JSON retry', async () => {
    process.env.AI_MOCK_OLLAMA_MODE = 'invalid-json';
    const owner = await register(server, 'invalid-ai@example.com', 'Invalid AI');
    const fixture = await createAiImpactFixture(prisma, owner.body.id);

    const started = await request(server)
      .post(`/api/impacts/${fixture.impactId}/ai-analyze`)
      .set('Cookie', owner.cookies)
      .send({});
    const run = await waitForRun(server, owner.cookies, started.body.aiRunId);

    expect(run.body.status).toBe('FAILED');
    expect(run.body.errorMessage).toContain('invalid response');
    expect(run.body.tasks[0]).toMatchObject({
      taskType: 'IMPACT_ANALYSIS',
      status: 'FAILED'
    });
    expect(run.body.repairProposals).toHaveLength(0);
  });

  it('protects AI runs and repair proposals by owner', async () => {
    const owner = await register(server, 'ai-owner-only@example.com', 'Owner');
    const other = await register(server, 'ai-other@example.com', 'Other');
    const fixture = await createAiImpactFixture(prisma, owner.body.id);

    const started = await request(server)
      .post(`/api/impacts/${fixture.impactId}/ai-analyze`)
      .set('Cookie', owner.cookies)
      .send({});
    const run = await waitForRun(server, owner.cookies, started.body.aiRunId);
    const proposalId = run.body.repairProposals[0].id;

    const crossRun = await request(server)
      .get(`/api/ai-runs/${run.body.id}`)
      .set('Cookie', other.cookies);
    expect(crossRun.status).toBe(404);

    const crossProposal = await request(server)
      .get(`/api/repair-proposals/${proposalId}`)
      .set('Cookie', other.cookies);
    expect(crossProposal.status).toBe(404);
  });
});

async function createAiImpactFixture(prisma: PrismaService, ownerId: string) {
  const project = await prisma.project.create({
    data: {
      name: 'AI Repair Project',
      ownerId
    }
  });
  const provider = await prisma.apiProvider.create({
    data: {
      name: 'Customer API',
      projectId: project.id
    }
  });
  const contract = await prisma.contract.create({
    data: {
      name: 'Customer Contract',
      providerId: provider.id
    }
  });
  const oldSpec = {
    openapi: '3.0.3',
    paths: {
      '/users/{id}': {
        get: {
          responses: {
            '200': {
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      name: { type: 'string' },
                      email: { type: 'string' }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  };
  const newSpec = {
    ...oldSpec,
    paths: {
      '/users/{id}': {
        get: {
          responses: {
            '200': {
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      name: { type: 'string' },
                      primaryEmail: { type: 'string' }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  };
  const oldVersion = await prisma.contractVersion.create({
    data: {
      contractId: contract.id,
      versionLabel: 'v1',
      specification: JSON.stringify(oldSpec),
      normalizedSpecification: JSON.stringify(oldSpec),
      specificationFormat: 'JSON',
      openapiVersion: '3.0.3',
      contentHash: sha256(oldSpec),
      source: 'UPLOAD'
    }
  });
  const newVersion = await prisma.contractVersion.create({
    data: {
      contractId: contract.id,
      versionLabel: 'v2',
      specification: JSON.stringify(newSpec),
      normalizedSpecification: JSON.stringify(newSpec),
      specificationFormat: 'JSON',
      openapiVersion: '3.0.3',
      contentHash: sha256(newSpec),
      source: 'UPLOAD'
    }
  });
  const change = await prisma.contractChange.create({
    data: {
      contractId: contract.id,
      oldVersionId: oldVersion.id,
      newVersionId: newVersion.id,
      comparisonId: sha256(`${contract.id}:${oldVersion.id}:${newVersion.id}`),
      fingerprint: sha256('response-property-removed-email'),
      changeType: 'RESPONSE_PROPERTY_REMOVED',
      category: 'RESPONSE',
      severity: 'HIGH',
      breaking: true,
      path: '/users/{id}',
      method: 'GET',
      location: { property: 'email' },
      oldValue: { property: 'email', schema: { type: 'string' } },
      newValue: Prisma.JsonNull,
      summary: 'Response property email was removed',
      description: 'GET /users/{id} no longer defines the email response property.'
    }
  });
  await prisma.finding.create({
    data: {
      projectId: project.id,
      contractChangeId: change.id,
      title: 'GET /users/{id}: email removed',
      description: change.description,
      severity: 'HIGH'
    }
  });

  const consumerRoot = resolveFixturePath('fixtures', 'consumers', 'basic-nextjs');
  const absoluteFilePath = resolve(consumerRoot, 'src', 'app', 'customer', 'page.tsx');
  if (!existsSync(absoluteFilePath)) {
    throw new Error(`Missing fixture file: ${absoluteFilePath}`);
  }

  const consumer = await prisma.consumer.create({
    data: {
      name: 'Customer Frontend',
      type: 'FRONTEND',
      localPath: consumerRoot,
      language: 'TYPESCRIPT',
      framework: 'Next.js',
      packageManager: 'PNPM',
      projectId: project.id
    }
  });
  const scan = await prisma.scan.create({
    data: {
      consumerId: consumer.id,
      status: 'COMPLETED',
      sourceType: 'LOCAL',
      rootPath: consumerRoot,
      filesScanned: 2,
      usagesFound: 1,
      impactsFound: 1,
      startedAt: new Date(),
      completedAt: new Date()
    }
  });
  await prisma.apiUsage.create({
    data: {
      scanId: scan.id,
      consumerId: consumer.id,
      filePath: 'src/app/customer/page.tsx',
      lineNumber: 6,
      columnNumber: 19,
      symbol: 'user',
      usageType: 'RESPONSE_PROPERTY',
      endpoint: '/users/{id}',
      httpMethod: 'GET',
      propertyPath: 'email',
      accessType: 'DIRECT',
      confidence: 'HIGH',
      snippet: '  console.log(user.email);'
    }
  });
  const impact = await prisma.consumerImpact.create({
    data: {
      consumerId: consumer.id,
      contractChangeId: change.id,
      scanId: scan.id,
      filePath: 'src/app/customer/page.tsx',
      lineNumber: 6,
      columnNumber: 19,
      symbol: 'user',
      usageType: 'RESPONSE_PROPERTY',
      propertyPath: 'email',
      endpoint: '/users/{id}',
      httpMethod: 'GET',
      confidence: 'HIGH',
      message: 'Response property email was removed but this consumer still reads user.email.',
      snippet: '  console.log(user.email);'
    }
  });

  return {
    impactId: impact.id,
    absoluteFilePath
  };
}

async function waitForRun(server: Parameters<typeof request>[0], cookies: CookieJar, aiRunId: string) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const response = await request(server).get(`/api/ai-runs/${aiRunId}`).set('Cookie', cookies);
    if (['COMPLETED', 'FAILED', 'TIMEOUT', 'CANCELLED'].includes(response.body.status)) {
      return response;
    }
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 25));
  }
  throw new Error(`AI run ${aiRunId} did not finish in time.`);
}

function resolveFixturePath(...parts: string[]) {
  const candidates = [
    resolve(process.cwd(), ...parts),
    resolve(process.cwd(), '..', '..', ...parts)
  ];
  const match = candidates.find((candidate) => existsSync(candidate));
  return match ?? candidates[0] ?? resolve(...parts);
}

function sha256(value: unknown) {
  return createHash('sha256')
    .update(typeof value === 'string' ? value : JSON.stringify(value))
    .digest('hex');
}
