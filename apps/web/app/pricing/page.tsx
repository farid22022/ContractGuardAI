import type { Metadata } from 'next';
import Link from 'next/link';
import { CheckCircle2 } from 'lucide-react';
import {
  CTASection,
  MarketingLayout,
  ScrollReveal,
  SectionHeading
} from '@/components/marketing/marketing-layout';

export const metadata: Metadata = {
  title: 'ContractGuard AI Pricing',
  description: 'Local-first developer tool pricing for ContractGuard AI.',
  alternates: { canonical: '/pricing' }
};

const plans = [
  {
    name: 'Developer',
    price: '$0',
    note: 'Available as a local-first developer tool.',
    features: ['Local OpenAPI analysis', 'JavaScript/TypeScript scanning', 'Local Ollama agent', 'Contract test generation', 'Docker validation'],
    cta: 'Get started',
    href: '/register',
    featured: true
  },
  {
    name: 'Team',
    price: 'Coming soon',
    note: 'Planned for shared engineering workflows.',
    features: ['Shared projects', 'Team review workflows', 'CI integration', 'Organization dashboards'],
    cta: 'Explore solutions',
    href: '/solutions',
    featured: false
  },
  {
    name: 'Enterprise',
    price: 'Coming soon',
    note: 'Future governance and enterprise controls.',
    features: ['Advanced governance', 'SSO', 'Organization controls', 'Enterprise integrations'],
    cta: 'Read status',
    href: '/careers',
    featured: false
  }
];

export default function PricingPage() {
  return (
    <MarketingLayout>
      <main>
        <section className="marketing-grid px-4 py-20 sm:px-6 lg:px-8">
          <ScrollReveal>
            <SectionHeading
              eyebrow="Pricing"
              title="A local-first project today, built for team workflows tomorrow."
              description="ContractGuard AI is currently available as a local-first developer tool. No payment workflow is implemented in this MVP."
              align="center"
            />
          </ScrollReveal>
        </section>

        <section className="px-4 pb-20 sm:px-6 lg:px-8">
          <div className="mx-auto grid max-w-7xl gap-5 lg:grid-cols-3">
            {plans.map((plan, index) => (
              <ScrollReveal key={plan.name} delay={index * 100}>
                <article className={plan.featured ? 'cg-card h-full border-accent bg-brand-orange-soft p-7' : 'cg-card h-full p-7'}>
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-2xl font-semibold text-ink">{plan.name}</h2>
                    {plan.featured && <span className="rounded-full bg-accent px-3 py-1 text-xs font-semibold text-white">Current</span>}
                  </div>
                  <p className="mt-6 text-5xl font-semibold text-ink">{plan.price}</p>
                  <p className="mt-4 min-h-14 text-sm leading-6 text-muted">{plan.note}</p>
                  <div className="mt-8 grid gap-3">
                    {plan.features.map((feature) => (
                      <div key={feature} className="flex items-start gap-2 text-sm text-ink">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-good" aria-hidden />
                        {feature}
                      </div>
                    ))}
                  </div>
                  <Link
                    className={plan.featured ? 'mt-8 inline-flex w-full justify-center rounded-full bg-accent px-5 py-3 text-sm font-semibold text-white shadow-orange' : 'mt-8 inline-flex w-full justify-center rounded-full border border-line bg-paper px-5 py-3 text-sm font-semibold text-ink'}
                    href={plan.href}
                  >
                    {plan.cta}
                  </Link>
                </article>
              </ScrollReveal>
            ))}
          </div>
        </section>

        <CTASection title="Start locally. Keep the workflow controlled." description="No billing is required for the current local-first project." />
      </main>
    </MarketingLayout>
  );
}
