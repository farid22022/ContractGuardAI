import type { Metadata } from 'next';
import {
  CTASection,
  FeatureCard,
  ImpactAnalysisMockup,
  MarketingLayout,
  ScrollReveal,
  SectionHeading
} from '@/components/marketing/marketing-layout';

export const metadata: Metadata = {
  title: 'ContractGuard AI - API Reliability for Engineering Teams',
  description: 'Example workflows for teams that depend on APIs.',
  alternates: { canonical: '/customers' }
};

const stories: Array<[string, string, string]> = [
  ['Frontend teams', 'A renamed field is found in Profile.tsx before release.', 'Review the exact file and line, then validate the proposed repair.'],
  ['Microservice teams', 'A provider contract changes before downstream services are ready.', 'Map provider drift to consumers and create a safer release path.'],
  ['Platform teams', 'Every API change needs the same review standard.', 'Connect diffing, impact analysis, validation, and approval into one workflow.'],
  ['Developer tooling teams', 'AI suggestions need guardrails.', 'Use deterministic facts, local proposals, validation, and human approval.']
];

export default function CustomersPage() {
  return (
    <MarketingLayout>
      <main>
        <section className="marketing-grid px-4 py-20 sm:px-6 lg:px-8">
          <ScrollReveal>
            <SectionHeading
              eyebrow="Customers"
              title="Built for teams that depend on APIs."
              description="ContractGuard is an independent project, so this page uses example workflows instead of fabricated customer stories, logos, or unmeasured metrics."
              align="center"
            />
          </ScrollReveal>
        </section>

        <section className="px-4 pb-20 sm:px-6 lg:px-8">
          <div className="mx-auto grid max-w-7xl gap-5 lg:grid-cols-2">
            {stories.map(([team, title, description], index) => (
              <ScrollReveal key={team} delay={index * 100}>
                <FeatureCard eyebrow={team} title={title} description={description} className="h-full p-8">
                  {index === 0 ? <ImpactAnalysisMockup /> : null}
                </FeatureCard>
              </ScrollReveal>
            ))}
          </div>
        </section>

        <section className="bg-night px-4 py-20 text-white sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <SectionHeading
              eyebrow="No invented proof"
              title="The product story stays grounded in the workflow."
              description="The site describes the real ContractGuard architecture and demo path without pretending to have customers or production statistics."
              tone="dark"
            />
          </div>
        </section>

        <CTASection title="Create a safer API change workflow." description="Give teams a shared view of contract drift, affected code, repair proposals, and validation." />
      </main>
    </MarketingLayout>
  );
}
