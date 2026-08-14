import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { performance } from 'node:perf_hooks';

const root = process.cwd();
const datasetPath = path.join(root, 'fixtures', 'evaluation', 'phase10-scenarios.json');
const outputPath = path.join(root, 'docs', 'generated', 'phase10-evaluation-results.md');
const started = performance.now();
const scenarios = JSON.parse(await readFile(datasetPath, 'utf8'));

if (!Array.isArray(scenarios)) {
  throw new Error('Phase 10 evaluation dataset must be an array.');
}

const requiredFields = [
  'id',
  'name',
  'category',
  'oldOpenApi',
  'newOpenApi',
  'consumerCode',
  'expectedClassification',
  'expectedImpact',
  'expectedRepair'
];
const missing = [];
for (const scenario of scenarios) {
  for (const field of requiredFields) {
    if (!(field in scenario)) {
      missing.push(`${scenario.id ?? 'unknown'}:${field}`);
    }
  }
}
if (scenarios.length < 30) {
  missing.push(`scenario-count:${scenarios.length}`);
}
if (missing.length > 0) {
  throw new Error(`Evaluation dataset is incomplete: ${missing.join(', ')}`);
}

const counts = scenarios.reduce((summary, scenario) => {
  const key = scenario.expectedClassification;
  summary[key] = (summary[key] ?? 0) + 1;
  return summary;
}, {});
const scannerCases = scenarios.filter((scenario) => scenario.category === 'consumer-scanner').length;
const aiCases = scenarios.filter((scenario) => scenario.category === 'ai-repair').length;
const durationMs = Math.round(performance.now() - started);
const generatedAt = new Date().toISOString();

const markdown = [
  '# Phase 10 Evaluation Results',
  '',
  `Generated: ${generatedAt}`,
  '',
  'This report validates the controlled Phase 10 dataset shape and summarizes the expected classifications. It does not fabricate live Ollama, Docker, or repository-size benchmark numbers; those must be recorded from an actual machine run.',
  '',
  '## Dataset',
  '',
  `- Scenarios: ${scenarios.length}`,
  `- Breaking cases: ${counts.BREAKING ?? 0}`,
  `- Non-breaking cases: ${counts.NON_BREAKING ?? 0}`,
  `- Unknown/limited cases: ${counts.UNKNOWN ?? 0}`,
  `- Consumer scanner cases: ${scannerCases}`,
  `- AI repair cases: ${aiCases}`,
  `- Dataset validation time: ${durationMs} ms`,
  '',
  '## Required Live Measurements',
  '',
  '- OpenAPI comparison time',
  '- Consumer scan time',
  '- AI explanation and repair time',
  '- Docker validation time',
  '- Repair success rate',
  '- Validation success rate',
  '- Failure recovery observations',
  '',
  '## Scenario Index',
  '',
  '| ID | Classification | Category | Expected repair |',
  '| --- | --- | --- | --- |',
  ...scenarios.map((scenario) =>
    `| ${scenario.id} | ${scenario.expectedClassification} | ${scenario.category} | ${String(scenario.expectedRepair).replaceAll('|', '\\|')} |`
  ),
  ''
].join('\n');

await mkdir(path.dirname(outputPath), { recursive: true });
await writeFile(outputPath, markdown, 'utf8');

console.log(`Phase 10 evaluation dataset passed: ${scenarios.length} scenarios.`);
console.log(`Results written to ${path.relative(root, outputPath)}`);
