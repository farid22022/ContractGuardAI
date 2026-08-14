import type { Metadata } from 'next';
import {
  CTASection,
  FeatureCard,
  MarketingLayout,
  ScrollReveal,
  SectionHeading
} from '@/components/marketing/marketing-layout';

export const metadata: Metadata = {
  title: 'Careers at ContractGuard AI',
  description: 'ContractGuard AI vision and project status.',
  alternates: { canonical: '/careers' }
};

export default function CareersPage() {
  return (
    <MarketingLayout>
      <main>
        <section className="bg-accent px-4 py-24 text-white sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <ScrollReveal>
              <SectionHeading
                eyebrow="Careers"
                title="Build software that helps developers ship with confidence."
                description="ContractGuard exists to make software changes safer by connecting API contracts, code analysis, AI reasoning, automated validation, and developer review."
                tone="orange"
              />
            </ScrollReveal>
          </div>
        </section>

        <section className="px-4 py-20 sm:px-6 lg:px-8">
          <div className="mx-auto grid max-w-7xl gap-5 lg:grid-cols-3">
            <ScrollReveal>
              <FeatureCard eyebrow="Status" title="Independent project" description="ContractGuard is currently an independent project. There are no open roles to list." />
            </ScrollReveal>
            <ScrollReveal delay={120}>
              <FeatureCard eyebrow="Vision" title="Safety before speed" description="The project focuses on making API changes understandable, reviewable, and validated before merge." />
            </ScrollReveal>
            <ScrollReveal delay={240}>
              <FeatureCard eyebrow="Principles" title="AI stays bounded" description="AI proposes repairs, deterministic systems validate, and developers stay in control." />
            </ScrollReveal>
          </div>
        </section>

        <section className="bg-night px-4 py-20 text-white sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <SectionHeading
              eyebrow="How we think"
              title="The product should feel fast, careful, and developer-first."
              description="That means local-first analysis, explainable repair proposals, sandboxed validation, and explicit human approval."
              tone="dark"
            />
          </div>
        </section>

        <CTASection title="Interested in the project?" description="Explore the platform locally and review the full workflow from contract drift to draft PR." secondaryLabel="Read resources" secondaryHref="/resources" />
      </main>
    </MarketingLayout>
  );
}
