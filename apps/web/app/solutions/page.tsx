import type { Metadata } from 'next';
import {
  AgentMockup,
  ArrowLink,
  CTASection,
  FeatureCard,
  ImpactAnalysisMockup,
  MarketingLayout,
  ProductMockup,
  ScrollReveal,
  SectionHeading,
  ValidationPipeline,
  WorkflowStrip
} from '@/components/marketing/marketing-layout';

export const metadata: Metadata = {
  title: 'Make API Changes Safer for Every Team',
  description: 'Solutions for backend, frontend, platform, microservice, and developer tooling teams.',
  alternates: { canonical: '/solutions' }
};

const teams = [
  {
    eyebrow: 'Backend teams',
    title: 'Ship API changes with consumer context.',
    description: 'Compare OpenAPI versions, identify compatibility risks, and see which consumers depend on the changed contract.'
  },
  {
    eyebrow: 'Frontend teams',
    title: 'Find stale API usage without manual searching.',
    description: 'Trace response fields, request payloads, endpoint calls, and enum usage back to exact files and lines.'
  },
  {
    eyebrow: 'Platform teams',
    title: 'Create a consistent API reliability workflow.',
    description: 'Standardize contract checks, impact reports, validation, and developer review across projects.'
  },
  {
    eyebrow: 'Microservices',
    title: 'Understand downstream impact before deploy.',
    description: 'Connect provider contract changes to consumers and reduce late integration surprises.'
  },
  {
    eyebrow: 'Developer tooling',
    title: 'Keep AI useful and bounded.',
    description: 'Use deterministic analysis for facts, local AI for proposals, and validation for confidence.'
  }
];

export default function SolutionsPage() {
  return (
    <MarketingLayout>
      <main>
        <section className="marketing-grid px-4 py-20 sm:px-6 lg:px-8">
          <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-[0.92fr_1fr] lg:items-center">
            <ScrollReveal>
              <SectionHeading
                eyebrow="Solutions"
                title="Make API changes safer for every team."
                description="ContractGuard gives backend, frontend, platform, and microservice teams the same reviewable workflow from contract drift to validated repair."
              />
              <div className="mt-8">
                <ArrowLink href="/register">Start with a local project</ArrowLink>
              </div>
            </ScrollReveal>
            <ProductMockup compact />
          </div>
        </section>

        <section className="bg-accent px-4 py-20 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <ScrollReveal>
              <SectionHeading
                eyebrow="Team workflow"
                title="One path from contract change to review."
                description="Each team sees the same source of truth: what changed, what it affects, what repair is proposed, and whether validation passed."
                align="center"
                tone="orange"
              />
            </ScrollReveal>
            <div className="mt-12">
              <WorkflowStrip steps={['OpenAPI change', 'Compatibility check', 'Affected consumers', 'Repair proposal']} />
            </div>
          </div>
        </section>

        <section className="px-4 py-20 sm:px-6 lg:px-8">
          <div className="mx-auto grid max-w-7xl gap-4 lg:grid-cols-3">
            {teams.map((team, index) => (
              <ScrollReveal key={team.eyebrow} delay={index * 90}>
                <FeatureCard {...team} className="h-full" />
              </ScrollReveal>
            ))}
          </div>
        </section>

        <section className="bg-night px-4 py-20 text-white sm:px-6 lg:px-8">
          <div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-3">
            <ScrollReveal>
              <FeatureCard
                eyebrow="Impact"
                title="See downstream risk."
                description="Map API changes to consumers, files, and lines."
                tone="dark"
                className="h-full"
              >
                <ImpactAnalysisMockup />
              </FeatureCard>
            </ScrollReveal>
            <ScrollReveal delay={120}>
              <FeatureCard
                eyebrow="Agent"
                title="Use local AI for repair proposals."
                description="The agent works from deterministic impact context."
                tone="dark"
                className="h-full"
              >
                <AgentMockup />
              </FeatureCard>
            </ScrollReveal>
            <ScrollReveal delay={240}>
              <FeatureCard
                eyebrow="Validation"
                title="Prove the repair before review."
                description="Run the patch through validation before draft PR creation."
                tone="dark"
                className="h-full"
              >
                <ValidationPipeline />
              </FeatureCard>
            </ScrollReveal>
          </div>
        </section>

        <CTASection title="Give every API change a reviewable path." description="Detect, locate, repair, validate, and review before the change reaches production." />
      </main>
    </MarketingLayout>
  );
}
