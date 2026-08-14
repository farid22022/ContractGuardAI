import type { Metadata } from 'next';
import Link from 'next/link';
import { FileCode2 } from 'lucide-react';
import {
  CTASection,
  MarketingLayout,
  ScrollReveal,
  SectionHeading
} from '@/components/marketing/marketing-layout';

export const metadata: Metadata = {
  title: 'API Reliability & Developer Engineering Resources',
  description: 'Guides and engineering notes for API contracts, AI-assisted repair, and developer reliability workflows.',
  alternates: { canonical: '/resources' }
};

const resources: Array<[string, string, string]> = [
  ['Guide', 'Understanding API breaking changes', 'Removed fields, stricter schemas, enum drift, and endpoint changes explained for product teams.'],
  ['API contracts', 'How OpenAPI contract testing works', 'Use contracts as a shared language between provider and consumer teams.'],
  ['AI workflow', 'Designing safe AI code repair workflows', 'Keep AI proposals bounded by deterministic analysis, validation, and human approval.'],
  ['Developer tooling', 'Why deterministic analysis should control AI agents', 'Let rules identify facts and let AI explain or propose repairs from those facts.'],
  ['Local-first', 'Building local-first developer tools', 'Design systems where source code can stay inside the developer environment.'],
  ['Reliability', 'From contract diff to draft pull request', 'Connect detection, impact, repair, validation, and GitHub review into one workflow.']
];

export default function ResourcesPage() {
  return (
    <MarketingLayout>
      <main>
        <section className="marketing-grid px-4 py-20 sm:px-6 lg:px-8">
          <ScrollReveal>
            <SectionHeading
              eyebrow="Resources"
              title="Engineering notes for safer API changes."
              description="Static project resources for learning how contract monitoring, local AI, validation, and review fit together. These are example resources, not external publications."
              align="center"
            />
          </ScrollReveal>
        </section>

        <section className="px-4 pb-20 sm:px-6 lg:px-8">
          <div className="mx-auto grid max-w-7xl gap-4 md:grid-cols-2 lg:grid-cols-3">
            {resources.map(([category, title, description], index) => (
              <ScrollReveal key={title} delay={index * 80}>
                <Link href="/resources" className="cg-card group block h-full p-7">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">{category}</p>
                  <h2 className="mt-4 text-2xl font-semibold text-ink">{title}</h2>
                  <p className="mt-4 text-sm leading-6 text-muted">{description}</p>
                  <p className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-accent">
                    Read note <FileCode2 className="h-4 w-4 transition group-hover:translate-x-1" aria-hidden />
                  </p>
                </Link>
              </ScrollReveal>
            ))}
          </div>
        </section>

        <section className="bg-accent px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <SectionHeading
              eyebrow="Demo path"
              title="Explore the platform with a local demo."
              description="Use the included provider and consumer fixtures to walk through contract drift, impact, repair, validation, and review."
              tone="orange"
            />
          </div>
        </section>

        <CTASection />
      </main>
    </MarketingLayout>
  );
}
