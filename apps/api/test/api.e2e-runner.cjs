const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { existsSync } = require('node:fs');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const request = require('supertest');
const { Test } = require('@nestjs/testing');
const { Prisma } = require('@prisma/client');
const { AppModule } = require('../dist/app.module');
const { configureApp } = require('../dist/bootstrap');
const { ContractComparator } = require('../dist/contracts/analysis/contract-comparator');
const { OpenApiParserService } = require('../dist/contracts/openapi/openapi-parser.service');
const { PrismaService } = require('../dist/prisma/prisma.service');

function cookiesFrom(response) {
  const cookies = response.headers['set-cookie'];
  if (Array.isArray(cookies)) {
    return cookies;
  }
  return cookies ? [cookies] : [];
}

async function createApp() {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  return app;
}

async function resetDb(prisma) {
  await prisma.notification.deleteMany();
  await prisma.activityLog.deleteMany();
  await prisma.passwordResetToken.deleteMany();
  await prisma.gitHubOperation.deleteMany();
  await prisma.gitHubWebhookEvent.deleteMany();
  await prisma.gitHubCheckStatus.deleteMany();
  await prisma.gitHubPullRequest.deleteMany();
  await prisma.gitHubRepairCommit.deleteMany();
  await prisma.gitHubRepairBranch.deleteMany();
  await prisma.gitHubAnalysisStep.deleteMany();
  await prisma.gitHubAnalysis.deleteMany();
  await prisma.repositoryConfiguration.deleteMany();
  await prisma.project.updateMany({ data: { githubRepositoryId: null } });
  await prisma.consumer.updateMany({ data: { githubRepositoryId: null } });
  await prisma.gitHubRepository.deleteMany();
  await prisma.gitHubConnection.deleteMany();
  await prisma.validationAuditLog.deleteMany();
  await prisma.validationArtifact.deleteMany();
  await prisma.validationResult.deleteMany();
  await prisma.repairImpactResult.deleteMany();
  await prisma.repairVerification.deleteMany();
  await prisma.pactValidation.deleteMany();
  await prisma.baselineValidation.deleteMany();
  await prisma.patchApplication.deleteMany();
  await prisma.validationRun.deleteMany();
  await prisma.repairRun.deleteMany();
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
}

async function register(server, email, name = 'Test User') {
  const response = await request(server).post('/api/auth/register').send({
    name,
    email,
    password: 'secure-password',
  });

  assert.equal(response.status, 201);

  return {
    body: response.body,
    cookies: cookiesFrom(response),
  };
}

async function run() {
  process.env.AI_MOCK_OLLAMA = '1';
  process.env.VALIDATION_MOCK_DOCKER = '1';
  process.env.GITHUB_MOCK = '1';
  process.env.GITHUB_APP_WEBHOOK_SECRET = 'test-webhook-secret';
  process.env.OLLAMA_MODEL = 'qwen2.5-coder:3b';
  const app = await createApp();
  const prisma = app.get(PrismaService);
  const server = app.getHttpServer();

  try {
    await runCase('auth flow', async () => {
      await resetDb(prisma);

      const registered = await request(server).post('/api/auth/register').send({
        name: 'Demo Developer',
        email: 'demo@example.com',
        password: 'secure-password',
      });

      assert.equal(registered.status, 201);
      assert.equal(registered.body.name, 'Demo Developer');
      assert.equal(registered.body.email, 'demo@example.com');
      assert.equal(registered.body.passwordHash, undefined);
      assert.ok(cookiesFrom(registered).length > 0);

      const storedUser = await prisma.user.findUniqueOrThrow({
        where: { email: 'demo@example.com' },
      });
      assert.notEqual(storedUser.passwordHash, 'secure-password');

      const me = await request(server).get('/api/auth/me').set('Cookie', cookiesFrom(registered));
      assert.equal(me.status, 200);
      assert.equal(me.body.email, 'demo@example.com');

      const logout = await request(server).post('/api/auth/logout').set('Cookie', cookiesFrom(registered));
      assert.equal(logout.status, 200);
      assert.deepEqual(logout.body, { success: true });

      const loggedIn = await request(server).post('/api/auth/login').send({
        email: 'demo@example.com',
        password: 'secure-password',
      });
      assert.equal(loggedIn.status, 200);
      assert.ok(cookiesFrom(loggedIn).length > 0);

      const invalid = await request(server).post('/api/auth/login').send({
        email: 'demo@example.com',
        password: 'wrong-password',
      });
      assert.equal(invalid.status, 401);
      assert.equal(invalid.body.code, 'UNAUTHORIZED');
      assert.ok(invalid.body.requestId);

      const duplicate = await request(server).post('/api/auth/register').send({
        name: 'Duplicate',
        email: 'demo@example.com',
        password: 'secure-password',
      });
      assert.equal(duplicate.status, 409);
      assert.equal(duplicate.body.passwordHash, undefined);

      const unknownReset = await request(server).post('/api/auth/forgot-password').send({
        email: 'missing@example.com',
      });
      assert.equal(unknownReset.status, 200);
      assert.equal(unknownReset.body.success, true);
      assert.equal(unknownReset.body.devResetToken, undefined);

      const resetRequested = await request(server).post('/api/auth/forgot-password').send({
        email: 'demo@example.com',
      });
      assert.equal(resetRequested.status, 200);
      assert.equal(resetRequested.body.success, true);
      assert.ok(resetRequested.body.devResetToken);
      const resetToken = await prisma.passwordResetToken.findFirstOrThrow({
        where: { userId: storedUser.id },
      });
      assert.notEqual(resetToken.tokenHash, resetRequested.body.devResetToken);

      const reset = await request(server).post('/api/auth/reset-password').send({
        token: resetRequested.body.devResetToken,
        password: 'new-secure-password',
      });
      assert.equal(reset.status, 200);
      assert.equal(reset.body.success, true);

      const oldPassword = await request(server).post('/api/auth/login').send({
        email: 'demo@example.com',
        password: 'secure-password',
      });
      assert.equal(oldPassword.status, 401);

      const newPassword = await request(server).post('/api/auth/login').send({
        email: 'demo@example.com',
        password: 'new-secure-password',
      });
      assert.equal(newPassword.status, 200);
    });

    await runCase('project ownership', async () => {
      await resetDb(prisma);
      const owner = await register(server, 'owner@example.com', 'Owner');
      const other = await register(server, 'other@example.com', 'Other');

      const created = await request(server).post('/api/projects').set('Cookie', owner.cookies).send({
        name: 'Customer Management Platform',
        description: 'Customer API and frontend',
      });
      assert.equal(created.status, 201);

      const ownerList = await request(server).get('/api/projects').set('Cookie', owner.cookies);
      assert.equal(ownerList.status, 200);
      assert.equal(ownerList.body.length, 1);
      assert.equal(ownerList.body[0].providerCount, 0);
      assert.equal(ownerList.body[0].consumerCount, 0);

      const otherList = await request(server).get('/api/projects').set('Cookie', other.cookies);
      assert.equal(otherList.status, 200);
      assert.equal(otherList.body.length, 0);

      const crossUserRead = await request(server)
        .get(`/api/projects/${created.body.id}`)
        .set('Cookie', other.cookies);
      assert.equal(crossUserRead.status, 404);

      const updated = await request(server)
        .patch(`/api/projects/${created.body.id}`)
        .set('Cookie', owner.cookies)
        .send({ description: 'Updated description' });
      assert.equal(updated.status, 200);
      assert.equal(updated.body.description, 'Updated description');

      const crossUserDelete = await request(server)
        .delete(`/api/projects/${created.body.id}`)
        .set('Cookie', other.cookies);
      assert.equal(crossUserDelete.status, 404);

      const deleted = await request(server)
        .delete(`/api/projects/${created.body.id}`)
        .set('Cookie', owner.cookies);
      assert.equal(deleted.status, 200);
      assert.deepEqual(deleted.body, { success: true });
    });

    await runCase('provider ownership and validation', async () => {
      await resetDb(prisma);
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
      assert.equal(invalid.status, 400);

      const created = await request(server)
        .post(`/api/projects/${project.body.id}/providers`)
        .set('Cookie', owner.cookies)
        .send({
          name: 'Customer API',
          description: 'Main customer REST API.',
          baseUrl: 'https://api.example.com',
        });
      assert.equal(created.status, 201);

      const list = await request(server)
        .get(`/api/projects/${project.body.id}/providers`)
        .set('Cookie', owner.cookies);
      assert.equal(list.body.length, 1);

      const crossUserRead = await request(server)
        .get(`/api/providers/${created.body.id}`)
        .set('Cookie', other.cookies);
      assert.equal(crossUserRead.status, 404);

      const updated = await request(server)
        .patch(`/api/providers/${created.body.id}`)
        .set('Cookie', owner.cookies)
        .send({ name: 'Customer API v2' });
      assert.equal(updated.body.name, 'Customer API v2');

      const crossUserDelete = await request(server)
        .delete(`/api/providers/${created.body.id}`)
        .set('Cookie', other.cookies);
      assert.equal(crossUserDelete.status, 404);

      const deleted = await request(server)
        .delete(`/api/providers/${created.body.id}`)
        .set('Cookie', owner.cookies);
      assert.deepEqual(deleted.body, { success: true });
    });

    await runCase('consumer ownership and validation', async () => {
      await resetDb(prisma);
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
          packageManager: 'PNPM',
        });
      assert.equal(invalid.status, 400);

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
          localPath: 'C:\\Projects\\customer-frontend',
        });
      assert.equal(created.status, 201);

      const list = await request(server)
        .get(`/api/projects/${project.body.id}/consumers`)
        .set('Cookie', owner.cookies);
      assert.equal(list.body.length, 1);

      const crossUserRead = await request(server)
        .get(`/api/consumers/${created.body.id}`)
        .set('Cookie', other.cookies);
      assert.equal(crossUserRead.status, 404);

      const updated = await request(server)
        .patch(`/api/consumers/${created.body.id}`)
        .set('Cookie', owner.cookies)
        .send({ framework: 'React' });
      assert.equal(updated.body.framework, 'React');

      const crossUserDelete = await request(server)
        .delete(`/api/consumers/${created.body.id}`)
        .set('Cookie', other.cookies);
      assert.equal(crossUserDelete.status, 404);

      const deleted = await request(server)
        .delete(`/api/consumers/${created.body.id}`)
        .set('Cookie', owner.cookies);
      assert.deepEqual(deleted.body, { success: true });
    });

    await runCase('openapi parser and comparator rules', async () => {
      const parser = new OpenApiParserService();
      const comparator = new ContractComparator();

      const json = JSON.stringify(baseSpec());
      const parsedJson = parser.parse(json, 'openapi.json');
      assert.equal(parsedJson.openapiVersion, '3.0.3');
      assert.equal(parsedJson.format, 'JSON');

      const yaml = [
        'openapi: 3.1.0',
        'info:',
        '  title: Customer API',
        '  version: 1.0.0',
        'paths: {}',
      ].join('\n');
      const parsedYaml = parser.validate(yaml, 'openapi.yaml');
      assert.equal(parsedYaml.valid, true);
      assert.equal(parsedYaml.openapiVersion, '3.1.0');
      assert.equal(parsedYaml.format, 'yaml');

      const malformed = parser.validate('{', 'openapi.json');
      assert.equal(malformed.valid, false);

      const unsupported = parser.validate(
        JSON.stringify({ swagger: '2.0', info: { title: 'Old', version: '1' }, paths: {} }),
        'swagger.json',
      );
      assert.equal(unsupported.valid, false);
      assert.match(unsupported.errors[0].message, /OpenAPI 3.x/);

      const demo = comparator.compare(baseSpec(), renamedEmailSpec());
      assert.equal(demo.breakingChanges, 1);
      assert.equal(demo.nonBreakingChanges, 1);
      assert.ok(demo.changes.some((change) => change.changeType === 'RESPONSE_PROPERTY_REMOVED' && change.breaking));
      assert.ok(demo.changes.some((change) => change.changeType === 'RESPONSE_PROPERTY_ADDED' && !change.breaking));
      assert.ok(!demo.changes.some((change) => String(change.summary).toLowerCase().includes('renamed')));

      const endpointAdded = comparator.compare(baseSpec(), withExtraEndpoint());
      assert.ok(endpointAdded.changes.some((change) => change.changeType === 'ENDPOINT_ADDED' && !change.breaking));

      const endpointRemoved = comparator.compare(withExtraEndpoint(), baseSpec());
      assert.ok(endpointRemoved.changes.some((change) => change.changeType === 'ENDPOINT_REMOVED' && change.severity === 'CRITICAL'));

      const parameterAdded = comparator.compare(baseSpec(), withRequiredQueryParameter());
      assert.ok(parameterAdded.changes.some((change) => change.changeType === 'REQUIRED_PARAMETER_ADDED' && change.breaking));

      const requestRequired = comparator.compare(withPostRequestBody(false), withPostRequestBody(true));
      assert.ok(requestRequired.changes.some((change) => change.changeType === 'REQUIRED_REQUEST_PROPERTY_ADDED' && change.breaking));

      const enumRemoved = comparator.compare(withEnumValues(['active', 'inactive']), withEnumValues(['active']));
      assert.ok(enumRemoved.changes.some((change) => change.changeType === 'RESPONSE_ENUM_VALUE_REMOVED' && change.breaking));

      const enumAdded = comparator.compare(withEnumValues(['active']), withEnumValues(['active', 'inactive']));
      assert.ok(enumAdded.changes.some((change) => change.changeType === 'RESPONSE_ENUM_VALUE_ADDED' && !change.breaking));

      const nullableRestricted = comparator.compare(withNullableEmail(true), withNullableEmail(false));
      assert.ok(nullableRestricted.changes.some((change) => change.changeType === 'RESPONSE_PROPERTY_NULLABILITY_CHANGED' && change.breaking));

      const nullableRelaxed = comparator.compare(withNullableEmail(false), withNullableEmail(true));
      assert.ok(nullableRelaxed.changes.some((change) => change.changeType === 'RESPONSE_PROPERTY_NULLABILITY_CHANGED' && !change.breaking));
    });

    await runCase('contract version comparison and findings persistence', async () => {
      await resetDb(prisma);
      const owner = await register(server, 'contract-owner@example.com', 'Owner');
      const other = await register(server, 'contract-other@example.com', 'Other');

      const project = await request(server)
        .post('/api/projects')
        .set('Cookie', owner.cookies)
        .send({ name: 'Contract Project' });

      const provider = await request(server)
        .post(`/api/projects/${project.body.id}/providers`)
        .set('Cookie', owner.cookies)
        .send({ name: 'Customer API', baseUrl: 'https://api.example.com' });

      const contract = await request(server)
        .post(`/api/projects/${project.body.id}/contracts`)
        .set('Cookie', owner.cookies)
        .send({
          name: 'Customer API Contract',
          providerId: provider.body.id,
          specification: JSON.stringify(baseSpec()),
          versionLabel: 'v1',
          fileName: 'openapi.json',
        });
      assert.equal(contract.status, 201);
      assert.equal(contract.body.versions.length, 1);

      const duplicate = await request(server)
        .post(`/api/contracts/${contract.body.id}/versions`)
        .set('Cookie', owner.cookies)
        .send({
          specification: JSON.stringify(baseSpec()),
          versionLabel: 'v1-copy',
          fileName: 'openapi.json',
        });
      assert.equal(duplicate.status, 409);
      assert.equal(duplicate.body.code, 'DUPLICATE_CONTRACT_VERSION');

      const v2 = await request(server)
        .post(`/api/contracts/${contract.body.id}/versions`)
        .set('Cookie', owner.cookies)
        .send({
          specification: JSON.stringify(renamedEmailSpec()),
          versionLabel: 'v2',
          fileName: 'openapi.json',
        });
      assert.equal(v2.status, 201);

      const comparison = await request(server)
        .post(`/api/contracts/${contract.body.id}/compare`)
        .set('Cookie', owner.cookies)
        .send({
          oldVersionId: contract.body.versions[0].id,
          newVersionId: v2.body.id,
        });
      assert.equal(comparison.status, 201);
      assert.equal(comparison.body.totalChanges, 2);
      assert.equal(comparison.body.breakingChanges, 1);
      assert.equal(comparison.body.nonBreakingChanges, 1);

      const secondComparison = await request(server)
        .post(`/api/contracts/${contract.body.id}/compare`)
        .set('Cookie', owner.cookies)
        .send({
          oldVersionId: contract.body.versions[0].id,
          newVersionId: v2.body.id,
        });
      assert.equal(secondComparison.status, 201);
      assert.equal(secondComparison.body.totalChanges, 2);
      assert.equal(await prisma.contractChange.count(), 2);

      const findings = await request(server).get('/api/findings').set('Cookie', owner.cookies);
      assert.equal(findings.status, 200);
      assert.equal(findings.body.length, 1);
      assert.equal(findings.body[0].status, 'OPEN');
      assert.match(findings.body[0].title, /email/);

      const resolved = await request(server)
        .patch(`/api/findings/${findings.body[0].id}/status`)
        .set('Cookie', owner.cookies)
        .send({ status: 'RESOLVED' });
      assert.equal(resolved.body.status, 'RESOLVED');

      const crossUserRead = await request(server)
        .get(`/api/contracts/${contract.body.id}`)
        .set('Cookie', other.cookies);
      assert.equal(crossUserRead.status, 404);

      const crossUserFindings = await request(server).get('/api/findings').set('Cookie', other.cookies);
      assert.equal(crossUserFindings.body.length, 0);
    });

    await runCase('consumer scanner local impact analysis', async () => {
      await resetDb(prisma);
      const owner = await register(server, 'scanner-owner@example.com', 'Scanner Owner');
      const other = await register(server, 'scanner-other@example.com', 'Other');
      const setup = await createContractScenario(server, owner.cookies);
      const fixturePath = fixture('basic-nextjs');

      const consumer = await request(server)
        .post(`/api/projects/${setup.project.id}/consumers`)
        .set('Cookie', owner.cookies)
        .send({
          name: 'Customer Frontend',
          type: 'FRONTEND',
          language: 'TYPESCRIPT',
          framework: 'Next.js',
          packageManager: 'PNPM',
          localPath: fixturePath,
        });
      assert.equal(consumer.status, 201);

      const comparison = await request(server)
        .post(`/api/contracts/${setup.contract.id}/compare`)
        .set('Cookie', owner.cookies)
        .send({ oldVersionId: setup.v1.id, newVersionId: setup.v2.id });
      assert.equal(comparison.status, 201);

      const scan = await request(server)
        .post(`/api/consumers/${consumer.body.id}/scans`)
        .set('Cookie', owner.cookies);
      assert.equal(scan.status, 201);
      assert.equal(scan.body.status, 'COMPLETED');
      assert.ok(scan.body.usagesFound >= 2);
      assert.equal(scan.body.impactsFound, 1);

      const impact = scan.body.impacts.find((item) => item.propertyPath === 'email');
      assert.ok(impact);
      assert.equal(impact.confidence, 'HIGH');
      assert.equal(impact.usageType, 'RESPONSE_PROPERTY');
      assert.match(impact.filePath, /src\/app\/customer\/page\.tsx/);
      assert.ok(impact.lineNumber > 0);

      const report = await request(server)
        .get(`/api/scans/${scan.body.id}/report`)
        .set('Cookie', owner.cookies);
      assert.equal(report.status, 200);
      assert.equal(report.body.scanId, scan.body.id);
      assert.equal(report.body.impactsFound, 1);

      const reviewed = await request(server)
        .patch(`/api/impacts/${impact.id}/status`)
        .set('Cookie', owner.cookies)
        .send({ status: 'REVIEWED' });
      assert.equal(reviewed.status, 200);
      assert.equal(reviewed.body.status, 'REVIEWED');

      const crossUserScan = await request(server)
        .post(`/api/consumers/${consumer.body.id}/scans`)
        .set('Cookie', other.cookies);
      assert.equal(crossUserScan.status, 404);
    });

    await runCase('scanner file isolation and malformed handling', async () => {
      await resetDb(prisma);
      const owner = await register(server, 'scanner-files@example.com', 'Scanner Files');
      const project = await request(server)
        .post('/api/projects')
        .set('Cookie', owner.cookies)
        .send({ name: 'Scanner Project' });

      const malformed = await createConsumer(server, owner.cookies, project.body.id, 'Malformed', fixture('malformed'));
      const malformedScan = await request(server)
        .post(`/api/consumers/${malformed.body.id}/scans`)
        .set('Cookie', owner.cookies);
      assert.equal(malformedScan.status, 201);
      assert.equal(malformedScan.body.status, 'COMPLETED');
      assert.equal(malformedScan.body.files[0].status, 'FAILED');

      const ignored = await createConsumer(server, owner.cookies, project.body.id, 'Ignored', fixture('ignored-files'));
      const ignoredScan = await request(server)
        .post(`/api/consumers/${ignored.body.id}/scans`)
        .set('Cookie', owner.cookies);
      assert.equal(ignoredScan.status, 201);
      assert.ok(ignoredScan.body.files.every((file) => !file.filePath.includes('node_modules')));
    });

    await runCase('scanner zip traversal protection', async () => {
      await resetDb(prisma);
      const owner = await register(server, 'scanner-zip@example.com', 'Scanner Zip');
      const setup = await createContractScenario(server, owner.cookies);
      const consumer = await createConsumer(server, owner.cookies, setup.project.id, 'Archive Consumer');
      await request(server)
        .post(`/api/contracts/${setup.contract.id}/compare`)
        .set('Cookie', owner.cookies)
        .send({ oldVersionId: setup.v1.id, newVersionId: setup.v2.id });

      const validZip = makeStoredZip({
        'src/api.ts': [
          "import axios from 'axios';",
          'export async function getUser(id: string) {',
          '  const response = await axios.get(`/users/${id}`);',
          '  return response.data;',
          '}',
        ].join('\n'),
        'src/page.ts': [
          "import { getUser } from './api';",
          'export async function page(id: string) {',
          '  const user = await getUser(id);',
          '  console.log(user.email);',
          '}',
        ].join('\n'),
      });
      const archiveScan = await request(server)
        .post(`/api/consumers/${consumer.body.id}/scans/archive`)
        .set('Cookie', owner.cookies)
        .attach('file', validZip, { filename: 'consumer.zip', contentType: 'application/zip' });
      assert.equal(archiveScan.status, 201);
      assert.equal(archiveScan.body.status, 'COMPLETED');
      assert.equal(archiveScan.body.impactsFound, 1);

      const unsafeZip = makeStoredZip({ '../../evil.ts': 'export const evil = true;' });
      const rejected = await request(server)
        .post(`/api/consumers/${consumer.body.id}/scans/archive`)
        .set('Cookie', owner.cookies)
        .attach('file', unsafeZip, { filename: 'evil.zip', contentType: 'application/zip' });
      assert.equal(rejected.status, 400);
      assert.equal(rejected.body.code, 'INVALID_SOURCE_ARCHIVE');
    });

    await runCase('local AI status', async () => {
      await resetDb(prisma);
      delete process.env.AI_MOCK_OLLAMA_MODE;
      const owner = await register(server, 'ai-status@example.com', 'AI Status');

      const status = await request(server).get('/api/ai/status').set('Cookie', owner.cookies);
      assert.equal(status.status, 200);
      assert.equal(status.body.available, true);
      assert.equal(status.body.model, 'qwen2.5-coder:3b');
    });

    await runCase('local AI unavailable and model missing status', async () => {
      await resetDb(prisma);
      const owner = await register(server, 'ai-status-unavailable@example.com', 'AI Status');

      process.env.AI_MOCK_OLLAMA_MODE = 'unavailable';
      const unavailable = await request(server).get('/api/ai/status').set('Cookie', owner.cookies);
      assert.equal(unavailable.status, 200);
      assert.equal(unavailable.body.available, false);
      assert.match(unavailable.body.reason, /unavailable/i);

      process.env.AI_MOCK_OLLAMA_MODE = 'model-missing';
      const missing = await request(server).get('/api/ai/status').set('Cookie', owner.cookies);
      assert.equal(missing.status, 200);
      assert.equal(missing.body.available, false);
      assert.match(missing.body.reason, /model/i);

      delete process.env.AI_MOCK_OLLAMA_MODE;
    });

    await runCase('local AI repair proposal and approval boundary', async () => {
      await resetDb(prisma);
      delete process.env.AI_MOCK_OLLAMA_MODE;
      const owner = await register(server, 'ai-owner@example.com', 'AI Owner');
      const fixtureData = await createAiImpactFixture(prisma, owner.body.id);
      const originalSource = await readFile(fixtureData.absoluteFilePath, 'utf8');

      const started = await request(server)
        .post(`/api/impacts/${fixtureData.impactId}/ai-analyze`)
        .set('Cookie', owner.cookies)
        .send({});
      assert.equal(started.status, 201);
      assert.equal(started.body.status, 'PENDING');

      const runResponse = await waitForAiRun(server, owner.cookies, started.body.aiRunId);
      assert.equal(runResponse.body.status, 'COMPLETED');
      assert.deepEqual(runResponse.body.tasks.map((task) => task.status), [
        'COMPLETED',
        'COMPLETED',
        'COMPLETED',
        'COMPLETED',
      ]);

      const proposal = runResponse.body.repairProposals[0];
      assert.equal(proposal.status, 'PROPOSED');
      assert.match(proposal.diff, /user\.primaryEmail/);
      assert.equal(proposal.tests.length, 1);
      assert.equal(proposal.originalCodeHash.length, 64);

      const approved = await request(server)
        .post(`/api/repair-proposals/${proposal.id}/approve`)
        .set('Cookie', owner.cookies)
        .send({});
      assert.equal(approved.status, 201);
      assert.equal(approved.body.status, 'APPROVED');
      assert.equal(approved.body.tests[0].status, 'APPROVED');
      assert.equal(await readFile(fixtureData.absoluteFilePath, 'utf8'), originalSource);
    });

    await runCase('local AI stale proposal detection blocks approval', async () => {
      await resetDb(prisma);
      delete process.env.AI_MOCK_OLLAMA_MODE;
      const owner = await register(server, 'stale-ai@example.com', 'Stale AI');
      const fixtureData = await createAiImpactFixture(prisma, owner.body.id);
      const originalSource = await readFile(fixtureData.absoluteFilePath, 'utf8');

      const started = await request(server)
        .post(`/api/impacts/${fixtureData.impactId}/ai-analyze`)
        .set('Cookie', owner.cookies)
        .send({});
      const runResponse = await waitForAiRun(server, owner.cookies, started.body.aiRunId);
      const proposal = runResponse.body.repairProposals[0];

      await prisma.repairProposal.update({
        where: { id: proposal.id },
        data: { originalCodeHash: '0'.repeat(64) },
      });

      const detail = await request(server)
        .get(`/api/repair-proposals/${proposal.id}`)
        .set('Cookie', owner.cookies);
      assert.equal(detail.status, 200);
      assert.equal(detail.body.isStale, true);
      assert.match(detail.body.staleReason, /no longer matches/i);

      const approval = await request(server)
        .post(`/api/repair-proposals/${proposal.id}/approve`)
        .set('Cookie', owner.cookies)
        .send({});
      assert.equal(approval.status, 400);
      assert.equal(approval.body.code, 'REPAIR_PROPOSAL_STALE');
      assert.equal(await readFile(fixtureData.absoluteFilePath, 'utf8'), originalSource);
    });

    await runCase('local AI rejects unsafe patch paths', async () => {
      await resetDb(prisma);
      process.env.AI_MOCK_OLLAMA_MODE = 'malicious-path';
      const owner = await register(server, 'unsafe-ai@example.com', 'Unsafe AI');
      const fixtureData = await createAiImpactFixture(prisma, owner.body.id);

      const started = await request(server)
        .post(`/api/impacts/${fixtureData.impactId}/ai-analyze`)
        .set('Cookie', owner.cookies)
        .send({});
      const runResponse = await waitForAiRun(server, owner.cookies, started.body.aiRunId);
      assert.equal(runResponse.body.status, 'FAILED');
      assert.equal(runResponse.body.repairProposals[0].status, 'INVALID');
      assert.match(runResponse.body.repairProposals[0].validationMessage, /path/i);

      const approval = await request(server)
        .post(`/api/repair-proposals/${runResponse.body.repairProposals[0].id}/approve`)
        .set('Cookie', owner.cookies)
        .send({});
      assert.equal(approval.status, 400);
    });

    await runCase('local AI invalid JSON retry failure', async () => {
      await resetDb(prisma);
      process.env.AI_MOCK_OLLAMA_MODE = 'invalid-json';
      const owner = await register(server, 'invalid-ai@example.com', 'Invalid AI');
      const fixtureData = await createAiImpactFixture(prisma, owner.body.id);

      const started = await request(server)
        .post(`/api/impacts/${fixtureData.impactId}/ai-analyze`)
        .set('Cookie', owner.cookies)
        .send({});
      const runResponse = await waitForAiRun(server, owner.cookies, started.body.aiRunId);
      assert.equal(runResponse.body.status, 'FAILED');
      assert.match(runResponse.body.errorMessage, /invalid response/);
      assert.equal(runResponse.body.tasks[0].taskType, 'IMPACT_ANALYSIS');
      assert.equal(runResponse.body.tasks[0].status, 'FAILED');
      assert.equal(runResponse.body.repairProposals.length, 0);
    });

    await runCase('local AI timeout is stored on the run and task', async () => {
      await resetDb(prisma);
      process.env.AI_MOCK_OLLAMA_MODE = 'timeout';
      const owner = await register(server, 'timeout-ai@example.com', 'Timeout AI');
      const fixtureData = await createAiImpactFixture(prisma, owner.body.id);

      const started = await request(server)
        .post(`/api/impacts/${fixtureData.impactId}/ai-analyze`)
        .set('Cookie', owner.cookies)
        .send({});
      const runResponse = await waitForAiRun(server, owner.cookies, started.body.aiRunId);
      assert.equal(runResponse.body.status, 'TIMEOUT');
      assert.equal(runResponse.body.tasks[0].taskType, 'IMPACT_ANALYSIS');
      assert.equal(runResponse.body.tasks[0].status, 'TIMEOUT');
      assert.match(runResponse.body.errorMessage, /timed out/i);

      delete process.env.AI_MOCK_OLLAMA_MODE;
    });

    await runCase('local AI ownership enforcement', async () => {
      await resetDb(prisma);
      delete process.env.AI_MOCK_OLLAMA_MODE;
      const owner = await register(server, 'ai-owner-only@example.com', 'Owner');
      const other = await register(server, 'ai-other@example.com', 'Other');
      const fixtureData = await createAiImpactFixture(prisma, owner.body.id);

      const started = await request(server)
        .post(`/api/impacts/${fixtureData.impactId}/ai-analyze`)
        .set('Cookie', owner.cookies)
        .send({});
      const runResponse = await waitForAiRun(server, owner.cookies, started.body.aiRunId);
      const proposalId = runResponse.body.repairProposals[0].id;

      const crossRun = await request(server)
        .get(`/api/ai-runs/${runResponse.body.id}`)
        .set('Cookie', other.cookies);
      assert.equal(crossRun.status, 404);

      const crossProposal = await request(server)
        .get(`/api/repair-proposals/${proposalId}`)
        .set('Cookie', other.cookies);
      assert.equal(crossProposal.status, 404);
    });

    await runCase('phase 5 validates approved repair in isolated workspace', async () => {
      await resetDb(prisma);
      delete process.env.AI_MOCK_OLLAMA_MODE;
      delete process.env.VALIDATION_MOCK_MODE;
      const owner = await register(server, 'phase5-verified@example.com', 'Phase Five');
      const fixtureData = await createAiImpactFixture(prisma, owner.body.id, resolveFixturePath('fixtures', 'validation', 'repair-email'));
      const originalSource = await readFile(fixtureData.absoluteFilePath, 'utf8');
      const proposal = await createApprovedAiProposal(server, owner.cookies, fixtureData.impactId);

      const started = await request(server)
        .post(`/api/repair-proposals/${proposal.id}/validate`)
        .set('Cookie', owner.cookies)
        .send({});
      assert.equal(started.status, 201);
      assert.equal(started.body.status, 'PENDING');

      const runResponse = await waitForRepairRun(server, owner.cookies, started.body.id);
      assert.equal(runResponse.body.patchApplication.status, 'APPLIED');
      assert.equal(runResponse.body.repairImpactResult.status, 'RESOLVED');
      assert.equal(runResponse.body.repairVerification.status, 'VERIFIED');
      assert.equal(runResponse.body.validationResult.overallStatus, 'PASSED');
      assert.equal(await readFile(fixtureData.absoluteFilePath, 'utf8'), originalSource);

      const report = await request(server)
        .get(`/api/repair-runs/${started.body.id}/report`)
        .set('Cookie', owner.cookies);
      assert.equal(report.status, 200);
      assert.equal(report.body.overallStatus, 'VERIFIED');
      assert.equal(report.body.patch.status, 'APPLIED');
    });

    await runCase('phase 5 stale approved proposal stops before patching', async () => {
      await resetDb(prisma);
      delete process.env.AI_MOCK_OLLAMA_MODE;
      delete process.env.VALIDATION_MOCK_MODE;
      const owner = await register(server, 'phase5-stale@example.com', 'Phase Five');
      const fixtureData = await createAiImpactFixture(prisma, owner.body.id, resolveFixturePath('fixtures', 'validation', 'repair-email'));
      const proposal = await createApprovedAiProposal(server, owner.cookies, fixtureData.impactId);

      await prisma.repairProposal.update({
        where: { id: proposal.id },
        data: { originalCodeHash: '1'.repeat(64) },
      });

      const started = await request(server)
        .post(`/api/repair-proposals/${proposal.id}/validate`)
        .set('Cookie', owner.cookies)
        .send({});
      const runResponse = await waitForRepairRun(server, owner.cookies, started.body.id);
      assert.equal(runResponse.body.status, 'FAILED');
      assert.match(runResponse.body.errorMessage, /source code changed/i);
      assert.equal(runResponse.body.patchApplication.status, 'REJECTED');
    });

    await runCase('phase 5 rejects unsafe approved patch paths', async () => {
      await resetDb(prisma);
      delete process.env.AI_MOCK_OLLAMA_MODE;
      delete process.env.VALIDATION_MOCK_MODE;
      const owner = await register(server, 'phase5-path@example.com', 'Phase Five');
      const fixtureData = await createAiImpactFixture(prisma, owner.body.id, resolveFixturePath('fixtures', 'validation', 'repair-email'));
      const proposal = await createApprovedAiProposal(server, owner.cookies, fixtureData.impactId);

      await prisma.repairProposal.update({
        where: { id: proposal.id },
        data: {
          diff: '--- a/../../secret.txt\n+++ b/../../secret.txt\n@@\n-old\n+new',
        },
      });

      const started = await request(server)
        .post(`/api/repair-proposals/${proposal.id}/validate`)
        .set('Cookie', owner.cookies)
        .send({});
      const runResponse = await waitForRepairRun(server, owner.cookies, started.body.id);
      assert.equal(runResponse.body.status, 'FAILED');
      assert.equal(runResponse.body.patchApplication.status, 'REJECTED');
      assert.match(runResponse.body.errorMessage, /outside|path|traversal/i);
    });

    await runCase('phase 5 docker unavailable fails without host execution', async () => {
      await resetDb(prisma);
      delete process.env.AI_MOCK_OLLAMA_MODE;
      process.env.VALIDATION_MOCK_MODE = 'docker-unavailable';
      const owner = await register(server, 'phase5-docker@example.com', 'Phase Five');
      const fixtureData = await createAiImpactFixture(prisma, owner.body.id, resolveFixturePath('fixtures', 'validation', 'repair-email'));
      const proposal = await createApprovedAiProposal(server, owner.cookies, fixtureData.impactId);

      const started = await request(server)
        .post(`/api/repair-proposals/${proposal.id}/validate`)
        .set('Cookie', owner.cookies)
        .send({});
      const runResponse = await waitForRepairRun(server, owner.cookies, started.body.id);
      assert.equal(runResponse.body.status, 'FAILED');
      assert.match(runResponse.body.errorMessage, /docker/i);
      delete process.env.VALIDATION_MOCK_MODE;
    });

    await runCase('phase 5 timeout and validation failures are stored', async () => {
      await resetDb(prisma);
      delete process.env.AI_MOCK_OLLAMA_MODE;
      process.env.VALIDATION_MOCK_MODE = 'timeout';
      const owner = await register(server, 'phase5-timeout@example.com', 'Phase Five');
      const fixtureData = await createAiImpactFixture(prisma, owner.body.id, resolveFixturePath('fixtures', 'validation', 'repair-email'));
      const proposal = await createApprovedAiProposal(server, owner.cookies, fixtureData.impactId);

      const started = await request(server)
        .post(`/api/repair-proposals/${proposal.id}/validate`)
        .set('Cookie', owner.cookies)
        .send({});
      const runResponse = await waitForRepairRun(server, owner.cookies, started.body.id);
      assert.equal(runResponse.body.validationRuns.some((run) => run.status === 'TIMEOUT'), true);
      assert.equal(runResponse.body.repairVerification.status, 'FAILED');
      delete process.env.VALIDATION_MOCK_MODE;
    });

    await runCase('phase 5 build, test, and contract failures are deterministic', async () => {
      for (const [mode, expectedStage] of [
        ['test-failure', 'TEST'],
        ['build-failure', 'BUILD'],
        ['contract-failure', 'CONTRACT_TEST'],
      ]) {
        await resetDb(prisma);
        delete process.env.AI_MOCK_OLLAMA_MODE;
        process.env.VALIDATION_MOCK_MODE = mode;
        const owner = await register(server, `phase5-${mode}@example.com`, 'Phase Five');
        const fixtureData = await createAiImpactFixture(prisma, owner.body.id, resolveFixturePath('fixtures', 'validation', 'repair-email'));
        const proposal = await createApprovedAiProposal(server, owner.cookies, fixtureData.impactId);
        const started = await request(server)
          .post(`/api/repair-proposals/${proposal.id}/validate`)
          .set('Cookie', owner.cookies)
          .send({});
        const runResponse = await waitForRepairRun(server, owner.cookies, started.body.id);
        assert.equal(runResponse.body.repairVerification.status, 'FAILED');
        assert.equal(
          runResponse.body.validationRuns.some((run) => run.stage === expectedStage && run.status === 'FAILED'),
          true,
        );
      }
      delete process.env.VALIDATION_MOCK_MODE;
    });

    await runCase('phase 6 connects GitHub, syncs repositories, and links a consumer repo', async () => {
      await resetDb(prisma);
      const owner = await register(server, 'phase6-connect@example.com', 'Phase Six');
      const project = await request(server).post('/api/projects').set('Cookie', owner.cookies).send({ name: 'GitHub Project' });

      const mockToken = 'mock-access-token-for-encryption-test';
      const connected = await request(server).post('/api/github/mock/connect').set('Cookie', owner.cookies).send({
        accessToken: mockToken,
        tokenExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
      });
      assert.equal(connected.status, 201);
      assert.equal(connected.body.status, 'ACTIVE');
      assert.equal(connected.body.tokenStored, true);
      assert.equal(connected.body.encryptedAccessToken, undefined);
      assert.equal(connected.body.accessTokenDigest, undefined);
      assert.ok(connected.body._count.repositories >= 1);
      const storedConnection = await prisma.gitHubConnection.findFirstOrThrow({
        where: { userId: owner.body.id },
      });
      assert.ok(storedConnection.encryptedAccessToken);
      assert.notEqual(storedConnection.encryptedAccessToken, mockToken);
      assert.notEqual(storedConnection.accessTokenDigest, mockToken);

      const repositories = await request(server).get('/api/github/repositories').set('Cookie', owner.cookies);
      assert.equal(repositories.status, 200);
      assert.ok(repositories.body.length >= 2);
      const consumerRepository = repositories.body.find((repository) => repository.name === 'consumer');
      assert.ok(consumerRepository);

      const linked = await request(server)
        .post(`/api/github/repositories/${consumerRepository.id}/connect`)
        .set('Cookie', owner.cookies)
        .send({ projectId: project.body.id, role: 'CONSUMER', baseBranch: 'main', packageManager: 'pnpm' });
      assert.equal(linked.status, 201);
      assert.equal(linked.body.role, 'CONSUMER');

      const summary = await request(server).get(`/api/projects/${project.body.id}/github`).set('Cookie', owner.cookies);
      assert.equal(summary.status, 200);
      assert.equal(summary.body.connected, true);
      assert.equal(summary.body.repositories.length, 1);
    });

    await runCase('phase 7 analyzes GitHub repositories and stores repair proposals', async () => {
      await resetDb(prisma);
      const owner = await register(server, 'phase7-analysis@example.com', 'Phase Seven');
      const project = await request(server).post('/api/projects').set('Cookie', owner.cookies).send({ name: 'GitHub Analysis Project' });

      await request(server).post('/api/github/mock/connect').set('Cookie', owner.cookies).send({});
      const repositories = await request(server).get('/api/github/repositories').set('Cookie', owner.cookies);
      const providerRepository = repositories.body.find((repository) => repository.name === 'provider');
      const consumerRepository = repositories.body.find((repository) => repository.name === 'consumer');
      assert.ok(providerRepository);
      assert.ok(consumerRepository);

      const branches = await request(server)
        .get(`/api/github/repositories/${providerRepository.id}/branches`)
        .set('Cookie', owner.cookies);
      assert.equal(branches.status, 200);
      assert.ok(branches.body.some((branch) => branch.name === 'breaking-email-rename'));

      const providerLink = await request(server)
        .post(`/api/github/repositories/${providerRepository.id}/connect`)
        .set('Cookie', owner.cookies)
        .send({ projectId: project.body.id, role: 'PROVIDER', baseBranch: 'main', contractPath: 'openapi.yaml' });
      assert.equal(providerLink.status, 201);
      const consumerLink = await request(server)
        .post(`/api/github/repositories/${consumerRepository.id}/connect`)
        .set('Cookie', owner.cookies)
        .send({ projectId: project.body.id, role: 'CONSUMER', baseBranch: 'main', sourceDirectory: 'src', packageManager: 'pnpm' });
      assert.equal(consumerLink.status, 201);

      const started = await request(server)
        .post('/api/github/analyze')
        .set('Cookie', owner.cookies)
        .send({
          projectId: project.body.id,
          providerRepositoryId: providerRepository.id,
          providerBranch: 'breaking-email-rename',
          consumerRepositoryIds: [consumerRepository.id],
        });
      assert.equal(started.status, 201);

      const completed = await waitForGitHubAnalysis(server, owner.cookies, started.body.id);
      assert.equal(completed.body.status, 'COMPLETED');
      assert.equal(completed.body.steps.every((step) => ['PASSED', 'SKIPPED'].includes(step.status)), true);
      assert.equal(completed.body.repairProposals.length, 1);
      assert.equal(completed.body.repairProposals[0].status, 'PROPOSED');
      assert.match(completed.body.repairProposals[0].diff, /primaryEmail/);

      const jsonReport = await request(server)
        .get(`/api/github/analysis/${started.body.id}/report?format=json`)
        .set('Cookie', owner.cookies);
      assert.equal(jsonReport.status, 200);
      assert.equal(jsonReport.body.reportType, 'ContractGuardAnalysisReport');
      assert.equal(jsonReport.body.totals.repairProposals, 1);
      assert.equal(jsonReport.body.totals.breakingChanges, 1);

      const markdownReport = await request(server)
        .get(`/api/github/analysis/${started.body.id}/report?format=markdown`)
        .set('Cookie', owner.cookies);
      assert.equal(markdownReport.status, 200);
      assert.match(markdownReport.text, /ContractGuard Analysis Report/);
      assert.match(markdownReport.text, /primaryEmail/);

      const list = await request(server).get('/api/github/analysis').set('Cookie', owner.cookies);
      assert.equal(list.status, 200);
      assert.ok(list.body.some((analysis) => analysis.id === started.body.id));

      const duplicate = await request(server)
        .post('/api/projects/' + project.body.id + '/analyses')
        .set('Cookie', owner.cookies)
        .send({
          providerRepositoryId: providerRepository.id,
          providerBranch: 'breaking-email-rename',
          consumerRepositoryIds: [consumerRepository.id],
        });
      assert.equal(duplicate.status, 201);
      assert.equal(duplicate.body.id, started.body.id);
      assert.equal(duplicate.body.duplicate, true);

      const projectAnalyses = await request(server)
        .get('/api/projects/' + project.body.id + '/analyses')
        .set('Cookie', owner.cookies);
      assert.equal(projectAnalyses.status, 200);
      assert.ok(projectAnalyses.body.some((analysis) => analysis.id === started.body.id));

      const analysisDetail = await request(server).get('/api/analyses/' + started.body.id).set('Cookie', owner.cookies);
      assert.equal(analysisDetail.status, 200);
      assert.equal(analysisDetail.body.id, started.body.id);

      const breakingChanges = await request(server)
        .get('/api/analyses/' + started.body.id + '/breaking-changes')
        .set('Cookie', owner.cookies);
      assert.equal(breakingChanges.status, 200);
      assert.ok(breakingChanges.body.length >= 1);

      const breakingChangeDetail = await request(server)
        .get('/api/breaking-changes/' + breakingChanges.body[0].id)
        .set('Cookie', owner.cookies);
      assert.equal(breakingChangeDetail.status, 200);
      assert.equal(breakingChangeDetail.body.id, breakingChanges.body[0].id);

      const repairs = await request(server).get('/api/analyses/' + started.body.id + '/repairs').set('Cookie', owner.cookies);
      assert.equal(repairs.status, 200);
      assert.equal(repairs.body.length, 1);
      assert.equal(repairs.body[0].id, completed.body.repairProposals[0].id);

      const summary = await request(server).get('/api/dashboard/summary').set('Cookie', owner.cookies);
      assert.equal(summary.status, 200);
      assert.equal(summary.body.projects, 1);
      assert.equal(summary.body.activeAnalyses, 0);
      assert.ok(summary.body.breakingChanges >= 1);
      assert.ok(summary.body.pendingRepairs >= 1);

      const health = await request(server).get('/api/health');
      assert.equal(health.status, 200);
      assert.equal(health.body.status, 'ok');

      const ready = await request(server).get('/api/health/ready');
      assert.equal(ready.status, 200);
      assert.equal(ready.body.status, 'ready');

      const system = await request(server).get('/api/health/system').set('Cookie', owner.cookies);
      assert.equal(system.status, 200);
      assert.equal(system.body.components.database.ok, true);
      assert.equal(typeof system.body.components.worker.queue.queued, 'number');

      const metrics = await request(server).get('/api/metrics').set('Cookie', owner.cookies);
      assert.equal(metrics.status, 200);
      assert.ok(metrics.body.analyses.total >= 1);
      assert.equal(typeof metrics.body.queue.active, 'number');

      const recentAnalyses = await request(server).get('/api/dashboard/recent-analyses').set('Cookie', owner.cookies);
      assert.equal(recentAnalyses.status, 200);
      assert.ok(recentAnalyses.body.some((analysis) => analysis.id === started.body.id));

      const recentBreakingChanges = await request(server)
        .get('/api/dashboard/recent-breaking-changes')
        .set('Cookie', owner.cookies);
      assert.equal(recentBreakingChanges.status, 200);
      assert.ok(recentBreakingChanges.body.length >= 1);

      const recentRepairs = await request(server).get('/api/dashboard/recent-repairs').set('Cookie', owner.cookies);
      assert.equal(recentRepairs.status, 200);
      assert.ok(recentRepairs.body.some((repair) => repair.id === completed.body.repairProposals[0].id));

      const notifications = await request(server).get('/api/notifications').set('Cookie', owner.cookies);
      assert.equal(notifications.status, 200);
      assert.ok(notifications.body.some((notification) => notification.type === 'ANALYSIS_COMPLETED'));
      assert.ok(notifications.body.some((notification) => notification.type === 'REPAIR_READY'));

      const readAll = await request(server).patch('/api/notifications/read-all').set('Cookie', owner.cookies).send({});
      assert.equal(readAll.status, 200);
      assert.ok(readAll.body.count >= 1);

      const activity = await request(server).get('/api/activity').set('Cookie', owner.cookies);
      assert.equal(activity.status, 200);
      assert.ok(activity.body.some((entry) => entry.action === 'ANALYSIS_STARTED'));
      assert.ok(activity.body.some((entry) => entry.action === 'ANALYSIS_COMPLETED'));

      const blockedPr = await request(server)
        .post('/api/github/pull-requests')
        .set('Cookie', owner.cookies)
        .send({ analysisId: started.body.id });
      assert.equal(blockedPr.status, 400);
      assert.equal(blockedPr.body.code, 'REPAIR_RUN_REQUIRED');
    });

    await runCase('phase 6 creates a draft PR only from a verified repair', async () => {
      await resetDb(prisma);
      delete process.env.VALIDATION_MOCK_MODE;
      delete process.env.GITHUB_MOCK_BASE_SHA;
      delete process.env.GITHUB_MOCK_EXISTING_BRANCH;
      const owner = await register(server, 'phase6-pr@example.com', 'Phase Six');
      const fixtureData = await createAiImpactFixture(prisma, owner.body.id, resolveFixturePath('fixtures', 'validation', 'repair-email'));
      const proposal = await createApprovedAiProposal(server, owner.cookies, fixtureData.impactId);
      const started = await request(server).post(`/api/repair-proposals/${proposal.id}/validate`).set('Cookie', owner.cookies).send({});
      const runResponse = await waitForRepairRun(server, owner.cookies, started.body.id);
      assert.equal(runResponse.body.repairVerification.status, 'VERIFIED');

      await request(server).post('/api/github/mock/connect').set('Cookie', owner.cookies).send({});
      const repositories = await request(server).get('/api/github/repositories').set('Cookie', owner.cookies);
      const consumerRepository = repositories.body.find((repository) => repository.name === 'consumer');
      assert.ok(consumerRepository);
      await request(server)
        .post(`/api/github/repositories/${consumerRepository.id}/connect`)
        .set('Cookie', owner.cookies)
        .send({ projectId: runResponse.body.projectId, role: 'CONSUMER', baseBranch: 'main', packageManager: 'pnpm' });

      const created = await request(server)
        .post(`/api/repair-runs/${runResponse.body.id}/github/draft-pr`)
        .set('Cookie', owner.cookies)
        .send({});
      assert.equal(created.status, 201);
      assert.equal(created.body.draft, true);
      assert.equal(created.body.state, 'DRAFT');
      assert.match(created.body.branch.branchName, /^contractguard\/repair\//);
      assert.equal(created.body.baseBranch, 'main');
      assert.equal(created.body.checks.length, 1);
      assert.match(created.body.body, /does not automatically merge/i);

      const duplicate = await request(server)
        .post(`/api/repair-runs/${runResponse.body.id}/github/draft-pr`)
        .set('Cookie', owner.cookies)
        .send({});
      assert.equal(duplicate.status, 201);
      assert.equal(duplicate.body.id, created.body.id);
      assert.equal(await prisma.gitHubPullRequest.count(), 1);
    });

    await runCase('phase 6 blocks stale repositories and unsafe repair states', async () => {
      await resetDb(prisma);
      delete process.env.VALIDATION_MOCK_MODE;
      process.env.GITHUB_MOCK_BASE_SHA = 'new-base-sha';
      const owner = await register(server, 'phase6-stale@example.com', 'Phase Six');
      const fixtureData = await createAiImpactFixture(prisma, owner.body.id, resolveFixturePath('fixtures', 'validation', 'repair-email'));
      const proposal = await createApprovedAiProposal(server, owner.cookies, fixtureData.impactId);
      const started = await request(server).post(`/api/repair-proposals/${proposal.id}/validate`).set('Cookie', owner.cookies).send({});
      const runResponse = await waitForRepairRun(server, owner.cookies, started.body.id);
      await prisma.repairRun.update({
        where: { id: runResponse.body.id },
        data: { validatedSourceCommitSha: 'old-base-sha' },
      });
      await request(server).post('/api/github/mock/connect').set('Cookie', owner.cookies).send({});
      const repositories = await request(server).get('/api/github/repositories').set('Cookie', owner.cookies);
      const consumerRepository = repositories.body.find((repository) => repository.name === 'consumer');
      assert.ok(consumerRepository);
      await request(server)
        .post(`/api/github/repositories/${consumerRepository.id}/connect`)
        .set('Cookie', owner.cookies)
        .send({ projectId: runResponse.body.projectId, role: 'CONSUMER', baseBranch: 'main' });

      const blocked = await request(server)
        .post(`/api/repair-runs/${runResponse.body.id}/github/draft-pr`)
        .set('Cookie', owner.cookies)
        .send({});
      assert.equal(blocked.status, 400);
      assert.equal(blocked.body.code, 'STALE_REPOSITORY');

      await prisma.repairRun.update({
        where: { id: runResponse.body.id },
        data: { validatedSourceCommitSha: null },
      });
      await prisma.repairVerification.update({
        where: { repairRunId: runResponse.body.id },
        data: { status: 'FAILED', summary: 'Forced failure for Phase 6 blocking test.' },
      });
      const failed = await request(server)
        .post(`/api/repair-runs/${runResponse.body.id}/github/draft-pr`)
        .set('Cookie', owner.cookies)
        .send({});
      assert.equal(failed.status, 400);
      assert.equal(failed.body.code, 'REPAIR_NOT_VERIFIED');
      delete process.env.GITHUB_MOCK_BASE_SHA;
    });

    await runCase('phase 6 webhook signature verification and dedupe', async () => {
      await resetDb(prisma);
      const payload = {
        action: 'deleted',
        installation: { id: 'mock-installation' },
      };
      const raw = JSON.stringify(payload);
      const signature = `sha256=${require('node:crypto').createHmac('sha256', 'test-webhook-secret').update(raw).digest('hex')}`;

      const accepted = await request(server)
        .post('/api/github/webhook')
        .set('x-github-delivery', 'delivery-1')
        .set('x-github-event', 'installation')
        .set('x-hub-signature-256', signature)
        .send(payload);
      assert.equal(accepted.status, 201);
      assert.equal(accepted.body.status, 'PROCESSED');

      const duplicate = await request(server)
        .post('/api/github/webhook')
        .set('x-github-delivery', 'delivery-1')
        .set('x-github-event', 'installation')
        .set('x-hub-signature-256', signature)
        .send(payload);
      assert.equal(duplicate.status, 201);
      assert.equal(await prisma.gitHubWebhookEvent.count(), 1);

      const rejected = await request(server)
        .post('/api/github/webhook')
        .set('x-github-delivery', 'delivery-2')
        .set('x-github-event', 'installation')
        .set('x-hub-signature-256', 'sha256=bad')
        .send(payload);
      assert.equal(rejected.status, 400);
    });

    await runCase('phase 6 push webhook queues analysis for connected provider repository', async () => {
      await resetDb(prisma);
      const owner = await register(server, 'phase6-webhook-push@example.com', 'Webhook Push');
      const project = await request(server).post('/api/projects').set('Cookie', owner.cookies).send({ name: 'Webhook Project' });

      await request(server).post('/api/github/mock/connect').set('Cookie', owner.cookies).send({});
      const repositories = await request(server).get('/api/github/repositories').set('Cookie', owner.cookies);
      const providerRepository = repositories.body.find((repository) => repository.name === 'provider');
      const consumerRepository = repositories.body.find((repository) => repository.name === 'consumer');
      assert.ok(providerRepository);
      assert.ok(consumerRepository);

      await request(server)
        .post(`/api/github/repositories/${providerRepository.id}/connect`)
        .set('Cookie', owner.cookies)
        .send({ projectId: project.body.id, role: 'PROVIDER', baseBranch: 'main', contractPath: 'openapi.yaml' });
      await request(server)
        .post(`/api/github/repositories/${consumerRepository.id}/connect`)
        .set('Cookie', owner.cookies)
        .send({ projectId: project.body.id, role: 'CONSUMER', baseBranch: 'main', sourceDirectory: 'src', packageManager: 'pnpm' });

      const payload = {
        ref: 'refs/heads/main',
        before: 'mock-base-sha',
        after: 'mock-breaking-sha',
        installation: { id: 'mock-installation' },
        repository: { id: '1000', full_name: 'contractguard-demo/provider' },
      };
      const raw = JSON.stringify(payload);
      const signature = `sha256=${require('node:crypto').createHmac('sha256', 'test-webhook-secret').update(raw).digest('hex')}`;

      const accepted = await request(server)
        .post('/api/github/webhook')
        .set('x-github-delivery', 'delivery-push-1')
        .set('x-github-event', 'push')
        .set('x-hub-signature-256', signature)
        .send(payload);
      assert.equal(accepted.status, 201);
      assert.equal(accepted.body.status, 'PROCESSED');

      const analysis = await prisma.gitHubAnalysis.findFirstOrThrow({
        where: { projectId: project.body.id, providerRepositoryId: providerRepository.id },
        orderBy: { createdAt: 'desc' },
      });
      assert.equal(analysis.providerBaseCommitSha, 'mock-base-sha');
      assert.equal(analysis.providerTargetCommitSha, 'mock-breaking-sha');

      const completed = await waitForGitHubAnalysis(server, owner.cookies, analysis.id);
      assert.equal(completed.body.status, 'COMPLETED');
      assert.equal(completed.body.repairProposals.length, 1);
    });
  } finally {
    await app.close();
  }
}

async function createConsumer(server, cookies, projectId, name, localPath) {
  return request(server)
    .post(`/api/projects/${projectId}/consumers`)
    .set('Cookie', cookies)
    .send({
      name,
      type: 'FRONTEND',
      language: 'TYPESCRIPT',
      framework: 'Fixture',
      packageManager: 'PNPM',
      ...(localPath ? { localPath } : {}),
    });
}

async function createContractScenario(server, cookies) {
  const project = await request(server)
    .post('/api/projects')
    .set('Cookie', cookies)
    .send({ name: 'Contract Scanner Project' });
  const provider = await request(server)
    .post(`/api/projects/${project.body.id}/providers`)
    .set('Cookie', cookies)
    .send({ name: 'Customer API', baseUrl: 'https://api.example.com' });
  const contract = await request(server)
    .post(`/api/projects/${project.body.id}/contracts`)
    .set('Cookie', cookies)
    .send({
      name: 'Customer API Contract',
      providerId: provider.body.id,
      specification: JSON.stringify(baseSpec()),
      versionLabel: 'v1',
      fileName: 'openapi.json',
    });
  const v2 = await request(server)
    .post(`/api/contracts/${contract.body.id}/versions`)
    .set('Cookie', cookies)
    .send({
      specification: JSON.stringify(renamedEmailSpec()),
      versionLabel: 'v2',
      fileName: 'openapi.json',
    });

  return {
    project: project.body,
    provider: provider.body,
    contract: contract.body,
    v1: contract.body.versions[0],
    v2: v2.body,
  };
}

async function createAiImpactFixture(prisma, ownerId, consumerRootOverride) {
  const project = await prisma.project.create({
    data: {
      name: 'AI Repair Project',
      ownerId,
    },
  });
  const provider = await prisma.apiProvider.create({
    data: {
      name: 'Customer API',
      projectId: project.id,
    },
  });
  const contract = await prisma.contract.create({
    data: {
      name: 'Customer Contract',
      providerId: provider.id,
    },
  });
  const oldSpec = {
    openapi: '3.0.3',
    info: { title: 'Customer API', version: '1.0.0' },
    paths: {
      '/users/{id}': {
        get: {
          responses: {
            200: {
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      name: { type: 'string' },
                      email: { type: 'string' },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  };
  const newSpec = {
    openapi: '3.0.3',
    info: { title: 'Customer API', version: '2.0.0' },
    paths: {
      '/users/{id}': {
        get: {
          responses: {
            200: {
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      name: { type: 'string' },
                      primaryEmail: { type: 'string' },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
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
      source: 'UPLOAD',
    },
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
      source: 'UPLOAD',
    },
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
      description: 'GET /users/{id} no longer defines the email response property.',
    },
  });
  await prisma.finding.create({
    data: {
      projectId: project.id,
      contractChangeId: change.id,
      title: 'GET /users/{id}: email removed',
      description: change.description,
      severity: 'HIGH',
    },
  });

  const consumerRoot = consumerRootOverride ?? resolveFixturePath('fixtures', 'consumers', 'basic-nextjs');
  const absoluteFilePath = path.resolve(consumerRoot, 'src', 'app', 'customer', 'page.tsx');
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
      projectId: project.id,
    },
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
      completedAt: new Date(),
    },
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
      snippet: '  console.log(user.email);',
    },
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
      snippet: '  console.log(user.email);',
    },
  });

  return {
    impactId: impact.id,
    absoluteFilePath,
  };
}

async function waitForAiRun(server, cookies, aiRunId) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const response = await request(server).get(`/api/ai-runs/${aiRunId}`).set('Cookie', cookies);
    if (['COMPLETED', 'FAILED', 'TIMEOUT', 'CANCELLED'].includes(response.body.status)) {
      return response;
    }
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 25));
  }
  throw new Error(`AI run ${aiRunId} did not finish in time.`);
}

async function createApprovedAiProposal(server, cookies, impactId) {
  const started = await request(server)
    .post(`/api/impacts/${impactId}/ai-analyze`)
    .set('Cookie', cookies)
    .send({});
  const runResponse = await waitForAiRun(server, cookies, started.body.aiRunId);
  assert.equal(runResponse.body.status, 'COMPLETED');
  const proposal = runResponse.body.repairProposals[0];
  const approved = await request(server)
    .post(`/api/repair-proposals/${proposal.id}/approve`)
    .set('Cookie', cookies)
    .send({});
  assert.equal(approved.status, 201);
  assert.equal(approved.body.status, 'APPROVED');
  return approved.body;
}

async function waitForRepairRun(server, cookies, repairRunId) {
  for (let attempt = 0; attempt < 700; attempt += 1) {
    const response = await request(server).get(`/api/repair-runs/${repairRunId}`).set('Cookie', cookies);
    if (['COMPLETED', 'FAILED', 'TIMEOUT', 'CANCELLED', 'CLEANUP_FAILED'].includes(response.body.status)) {
      return response;
    }
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 50));
  }
  throw new Error(`Repair run ${repairRunId} did not finish in time.`);
}

async function waitForGitHubAnalysis(server, cookies, analysisId) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const response = await request(server).get(`/api/github/analysis/${analysisId}`).set('Cookie', cookies);
    if (['COMPLETED', 'FAILED'].includes(response.body.status)) {
      return response;
    }
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 25));
  }
  throw new Error(`GitHub analysis ${analysisId} did not finish in time.`);
}

function resolveFixturePath(...parts) {
  const candidates = [
    path.resolve(process.cwd(), ...parts),
    path.resolve(process.cwd(), '..', '..', ...parts),
  ];
  const match = candidates.find((candidate) => existsSync(candidate));
  return match ?? candidates[0] ?? path.resolve(...parts);
}

function sha256(value) {
  return createHash('sha256')
    .update(typeof value === 'string' ? value : JSON.stringify(value))
    .digest('hex');
}

function fixture(name) {
  return path.resolve(__dirname, '..', '..', '..', 'fixtures', 'consumers', name);
}

function makeStoredZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const [name, content] of Object.entries(entries)) {
    const nameBuffer = Buffer.from(name);
    const data = Buffer.from(content);
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuffer.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, nameBuffer, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuffer.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBuffer);
    offset += local.length + nameBuffer.length + data.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(entries).length, 8);
  end.writeUInt16LE(Object.keys(entries).length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...localParts, centralDirectory, end]);
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let index = 0; index < 8; index += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

async function runCase(name, fn) {
  await fn();
  console.log(`ok - ${name}`);
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});

function baseSpec() {
  return {
    openapi: '3.0.3',
    info: { title: 'Customer API', version: '1.0.0' },
    paths: {
      '/users/{id}': {
        get: {
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
          ],
          responses: {
            200: {
              description: 'User',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      name: { type: 'string' },
                      email: { type: 'string' },
                    },
                    required: ['id', 'name', 'email'],
                  },
                },
              },
            },
          },
        },
      },
    },
  };
}

function renamedEmailSpec() {
  const spec = baseSpec();
  const properties = spec.paths['/users/{id}'].get.responses[200].content['application/json'].schema.properties;
  delete properties.email;
  properties.primaryEmail = { type: 'string' };
  spec.paths['/users/{id}'].get.responses[200].content['application/json'].schema.required = ['id', 'name', 'primaryEmail'];
  spec.info.version = '2.0.0';
  return spec;
}

function withExtraEndpoint() {
  const spec = baseSpec();
  spec.paths['/orders'] = {
    get: {
      responses: {
        200: {
          description: 'Orders',
          content: {
            'application/json': {
              schema: { type: 'array', items: { type: 'object' } },
            },
          },
        },
      },
    },
  };
  return spec;
}

function withRequiredQueryParameter() {
  const spec = baseSpec();
  spec.paths['/users/{id}'].get.parameters.push({
    name: 'organizationId',
    in: 'query',
    required: true,
    schema: { type: 'string' },
  });
  return spec;
}

function withPostRequestBody(withEmail) {
  const spec = baseSpec();
  spec.paths['/users/{id}'].post = {
    requestBody: {
      content: {
        'application/json': {
          schema: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              ...(withEmail ? { email: { type: 'string' } } : {}),
            },
            required: withEmail ? ['name', 'email'] : ['name'],
          },
        },
      },
    },
    responses: { 201: { description: 'Created' } },
  };
  return spec;
}

function withEnumValues(values) {
  const spec = baseSpec();
  spec.paths['/users/{id}'].get.responses[200].content['application/json'].schema.properties.status = {
    type: 'string',
    enum: values,
  };
  return spec;
}

function withNullableEmail(nullable) {
  const spec = baseSpec();
  spec.paths['/users/{id}'].get.responses[200].content['application/json'].schema.properties.email.nullable = nullable;
  return spec;
}
