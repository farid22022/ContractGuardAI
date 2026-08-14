import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { createHash } from 'crypto';
import path from 'path';

const prisma = new PrismaClient();
const customerFrontendPath = path.resolve('fixtures', 'consumers', 'basic-nextjs');

const customerApiV1 = {
  openapi: '3.0.3',
  info: {
    title: 'Customer API',
    version: '1.0.0',
  },
  paths: {
    '/users/{id}': {
      get: {
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string' },
          },
        ],
        responses: {
          '200': {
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

async function main() {
  const passwordHash = await bcrypt.hash('demo-password', 12);

  const user = await prisma.user.upsert({
    where: { email: 'demo@contractguard.local' },
    update: {
      name: 'Demo Developer',
      passwordHash,
    },
    create: {
      name: 'Demo Developer',
      email: 'demo@contractguard.local',
      passwordHash,
    },
  });

  const project = await prisma.project.upsert({
    where: { id: 'seed-customer-platform' },
    update: {},
    create: {
      id: 'seed-customer-platform',
      name: 'Customer Management Platform',
      description: 'Customer API and frontend',
      ownerId: user.id,
    },
  });

  const provider = await prisma.apiProvider.upsert({
    where: { id: 'seed-customer-api' },
    update: {},
    create: {
      id: 'seed-customer-api',
      name: 'Customer API',
      description: 'Main customer REST API.',
      baseUrl: 'https://api.example.com',
      projectId: project.id,
    },
  });

  const contract = await prisma.contract.upsert({
    where: { id: 'seed-customer-api-contract' },
    update: {},
    create: {
      id: 'seed-customer-api-contract',
      name: 'Customer API Contract',
      description: 'OpenAPI contract for the Customer API.',
      providerId: provider.id,
    },
  });

  const normalizedSpecification = JSON.stringify(stableNormalize(customerApiV1));
  const contentHash = createHash('sha256').update(normalizedSpecification).digest('hex');

  await prisma.contractVersion.upsert({
    where: { id: 'seed-customer-api-contract-v1' },
    update: {},
    create: {
      id: 'seed-customer-api-contract-v1',
      contractId: contract.id,
      versionLabel: 'v1',
      specification: JSON.stringify(customerApiV1, null, 2),
      normalizedSpecification,
      specificationFormat: 'JSON',
      openapiVersion: '3.0.3',
      contentHash,
      source: 'UPLOAD',
    },
  });

  await prisma.consumer.upsert({
    where: { id: 'seed-customer-frontend' },
    update: {
      localPath: customerFrontendPath,
      repositoryUrl: 'https://github.com/example/customer-frontend',
    },
    create: {
      id: 'seed-customer-frontend',
      name: 'Customer Frontend',
      description: 'Next.js customer management UI.',
      type: 'FRONTEND',
      language: 'TYPESCRIPT',
      framework: 'Next.js',
      packageManager: 'PNPM',
      repositoryUrl: 'https://github.com/example/customer-frontend',
      localPath: customerFrontendPath,
      projectId: project.id,
    },
  });
}

function stableNormalize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => stableNormalize(item));
  }

  if (value && typeof value === 'object') {
    return Object.keys(value as Record<string, unknown>)
      .sort()
      .reduce<Record<string, unknown>>((result, key) => {
        const item = (value as Record<string, unknown>)[key];
        if (typeof item !== 'undefined') {
          result[key] = stableNormalize(item);
        }
        return result;
      }, {});
  }

  return value;
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
