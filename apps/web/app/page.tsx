import type { Metadata } from 'next';
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { AlertTriangle, CheckCircle2, FileCode2, ShieldCheck } from 'lucide-react';
import {
  AgentMockup,
  ArrowLink,
  CodeDiff,
  ContractDiffMockup,
  CTASection,
  FeatureCard,
  HumanApprovalMockup,
  ImpactAnalysisMockup,
  MarketingLayout,
  MiniArchitectureMap,
  OrangeHighlight,
  PrimaryLink,
  PullRequestMockup,
  ScrollReveal,
  SecondaryLink,
  SectionHeading,
  ValidationPipeline,
  WorkflowStrip
} from '@/components/marketing/marketing-layout';

export const metadata: Metadata = {
  title: 'ContractGuard AI - Catch breaking API changes before they break your app',
  description: 'Local-first API contract monitoring and AI-assisted repair for OpenAPI-based applications.',
  alternates: { canonical: '/' }
};

const problemCards = [
  ['Removed field', 'email', 'primaryEmail', 'Consumer affected'],
  ['Changed type', 'id: number', 'id: string', 'Type mismatch'],
  ['Renamed endpoint', '/users/me', '/profile/me', 'Route usage stale'],
  ['Required parameter', 'optional locale', 'required locale', 'Request fails']
] as const;

const useCases = [
  ['Backend teams', 'Ship contract changes with a clear view of downstream consumers.'],
  ['Frontend teams', 'Find stale API usage in files and lines before a deploy breaks UI flows.'],
  ['Platform teams', 'Create one developer-reviewed path from diff to validated repair.'],
  ['Microservice teams', 'Understand provider and consumer drift across distributed systems.']
] as const;

const resources = [
  ['Guide', 'Understanding API breaking changes'],
  ['Playbook', 'Designing safe AI repair workflows'],
  ['Workflow', 'From contract diff to draft PR']
] as const;

export default function HomePage() {
  return (
    <MarketingLayout>
      <main>
        <section className="marketing-grid bg-surface px-4 pb-20 pt-16 sm:px-6 lg:px-8 lg:pb-28 lg:pt-24">
          <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-[0.98fr_0.92fr] lg:items-center">
            <div>
              <div className="hero-rise inline-flex items-center gap-2 rounded-full border border-line bg-paper px-3 py-1.5 text-sm font-semibold text-muted shadow-panel">
                <ShieldCheck className="h-4 w-4 text-accent" aria-hidden />
                API contract reliability
              </div>
              <h1 className="hero-rise mt-7 max-w-5xl text-5xl font-semibold leading-[0.96] tracking-normal text-ink sm:text-6xl lg:text-7xl xl:text-8xl" style={{ '--hero-delay': '200ms' } as CSSProperties}>
                Catch breaking API changes
                <span className="block text-accent">before they break your app.</span>
              </h1>
              <p className="hero-rise mt-7 max-w-2xl text-lg leading-8 text-muted" style={{ '--hero-delay': '350ms' } as CSSProperties}>
                ContractGuard AI compares OpenAPI contracts, traces changes into consumer code, proposes repairs with a local coding agent, and validates them before you merge.
              </p>
              <div className="hero-rise mt-8 flex flex-wrap gap-3" style={{ '--hero-delay': '500ms' } as CSSProperties}>
                <PrimaryLink href="/register">Get started</PrimaryLink>
                <SecondaryLink href="#workflow">See how it works</SecondaryLink>
              </div>
            </div>
            <ContractDiffMockup />
          </div>
        </section>

        <section className="border-y border-line bg-paper px-4 py-9 sm:px-6 lg:px-8">
          <div className="mx-auto grid max-w-7xl gap-3 md:grid-cols-[0.8fr_1.2fr] md:items-center">
            <p className="text-sm font-semibold uppercase tracking-[0.14em] text-accent">Built for teams that depend on APIs</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {useCases.map(([title]) => (
                <div key={title} className="rounded-2xl border border-line bg-surface px-4 py-3 text-center text-sm font-semibold text-ink">
                  {title}
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="px-4 py-20 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <ScrollReveal>
              <SectionHeading
                eyebrow="The problem"
                title="API changes should not become production surprises."
                description="A backend change can be valid in isolation and still break the frontend, a partner integration, or a downstream service."
              />
            </ScrollReveal>
            <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {problemCards.map(([label, before, after, footer], index) => (
                <ScrollReveal key={label} delay={index * 110}>
                  <article className="cg-card h-full p-6">
                    <span className="inline-flex items-center gap-2 rounded-full bg-brand-orange-soft px-3 py-1 text-xs font-semibold text-accent">
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
                      Breaking change
                    </span>
                    <h3 className="mt-5 text-2xl font-semibold text-ink">{label}</h3>
                    <div className="mt-6 grid gap-2 font-mono text-sm">
                      <span className="rounded-2xl border border-line bg-brand-offwhite px-3 py-2">{before}</span>
                      <span className="text-center text-accent">downstream becomes</span>
                      <span className="rounded-2xl border border-line bg-white px-3 py-2">{after}</span>
                    </div>
                    <p className="mt-5 text-sm font-semibold text-muted">{footer}</p>
                  </article>
                </ScrollReveal>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-accent px-4 py-20 text-white sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <ScrollReveal>
              <SectionHeading
                eyebrow="The solution"
                title="From API change to validated repair."
                description="ContractGuard turns the whole response into one connected workflow: detect, locate, repair, validate, and review."
                align="center"
                tone="orange"
              />
            </ScrollReveal>
            <div id="workflow" className="mt-12">
              <WorkflowStrip steps={['Detect', 'Locate', 'Repair', 'Validate']} />
            </div>
          </div>
        </section>

        <section className="px-4 py-20 sm:px-6 lg:px-8">
          <div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-2">
            <ScrollReveal>
              <FeatureCard
                eyebrow="Know what changed"
                title="OpenAPI contract diffing with developer context."
                description="Compare versions and separate compatibility risk from ordinary API evolution."
                className="h-full p-8"
              >
                <CodeDiff before="email: string" after="primaryEmail: string" />
              </FeatureCard>
            </ScrollReveal>
            <ScrollReveal delay={120}>
              <FeatureCard
                eyebrow="Know what it affects"
                title="Trace breaking changes into real consumer code."
                description="Find the consumer applications, source files, and line-level usages that need review."
                className="h-full p-8"
              >
                <ImpactAnalysisMockup />
              </FeatureCard>
            </ScrollReveal>
          </div>
        </section>

        <section className="bg-night px-4 py-20 text-white sm:px-6 lg:px-8">
          <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-[0.9fr_1fr] lg:items-center">
            <ScrollReveal>
              <SectionHeading
                eyebrow="Local AI agent"
                title={<>AI that works inside the <OrangeHighlight>development loop.</OrangeHighlight></>}
                description="The agent reasons from known impact. Deterministic analysis provides the facts, local AI proposes a minimal repair, and validation proves whether the patch holds."
                tone="dark"
              />
            </ScrollReveal>
            <ScrollReveal delay={140}>
              <AgentMockup />
            </ScrollReveal>
          </div>
        </section>

        <section className="px-4 py-20 sm:px-6 lg:px-8">
          <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-[0.9fr_1fr] lg:items-center">
            <ScrollReveal>
              <SectionHeading
                eyebrow="Validation"
                title="Never trust an unvalidated patch."
                description="Marketing animations here are illustrative, but the signed-in validation workflow still runs against the real backend checks."
              />
              <div className="mt-8 grid gap-3 sm:grid-cols-2">
                {['Security check', 'Docker sandbox', 'TypeScript', 'Tests', 'Pact', 'Build'].map((item) => (
                  <div key={item} className="rounded-2xl border border-line bg-paper p-4 text-sm font-semibold text-ink shadow-panel">
                    <CheckCircle2 className="mb-3 h-4 w-4 text-good" aria-hidden />
                    {item}
                  </div>
                ))}
              </div>
            </ScrollReveal>
            <ScrollReveal delay={160}>
              <ValidationPipeline />
            </ScrollReveal>
          </div>
        </section>

        <section className="bg-brand-offwhite px-4 py-20 sm:px-6 lg:px-8">
          <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-[1fr_0.9fr] lg:items-center">
            <ScrollReveal>
              <HumanApprovalMockup />
            </ScrollReveal>
            <ScrollReveal delay={140}>
              <SectionHeading
                eyebrow="Developer control"
                title={<>AI proposes. <OrangeHighlight>You decide.</OrangeHighlight></>}
                description="ContractGuard stores proposals for review, but approval, rejection, validation, and draft PR creation stay explicit developer actions."
              />
            </ScrollReveal>
          </div>
        </section>

        <section className="bg-accent px-4 py-20 sm:px-6 lg:px-8">
          <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-[0.85fr_1fr] lg:items-center">
            <ScrollReveal>
              <SectionHeading
                eyebrow="GitHub workflow"
                title="From detection to a developer-reviewed pull request."
                description="Create a draft PR only after the proposal exists and validation has a reviewable result."
                tone="orange"
              />
              <Link className="mt-8 inline-flex rounded-full bg-night px-5 py-3 text-sm font-semibold text-white shadow-panel transition hover:-translate-y-0.5" href="/register">
                Connect GitHub
              </Link>
            </ScrollReveal>
            <ScrollReveal delay={150}>
              <PullRequestMockup />
            </ScrollReveal>
          </div>
        </section>

        <section className="px-4 py-20 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <ScrollReveal>
              <SectionHeading
                eyebrow="Use cases"
                title="A reliability workflow for the teams around an API."
                description="No fabricated customer logos or invented statistics. Just the teams ContractGuard is designed to help."
                align="center"
              />
            </ScrollReveal>
            <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {useCases.map(([title, description], index) => (
                <ScrollReveal key={title} delay={index * 100}>
                  <FeatureCard eyebrow="Team workflow" title={title} description={description} />
                </ScrollReveal>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-night px-4 py-20 text-white sm:px-6 lg:px-8">
          <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-[0.9fr_1fr] lg:items-center">
            <ScrollReveal>
              <SectionHeading
                eyebrow="Architecture"
                title="ContractGuard knows what changed, what it affects, and whether the fix works."
                description="The public story mirrors the real product architecture: contract diff, consumer scan, local agent, validation, and developer review."
                tone="dark"
              />
            </ScrollReveal>
            <ScrollReveal delay={120}>
              <MiniArchitectureMap />
            </ScrollReveal>
          </div>
        </section>

        <section className="px-4 py-20 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <ScrollReveal>
              <SectionHeading
                eyebrow="Resources"
                title="Engineering notes for safer API changes."
                description="Explore the reliability concepts behind contract monitoring, local AI repair, validation, and review."
              />
            </ScrollReveal>
            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {resources.map(([category, title], index) => (
                <ScrollReveal key={title} delay={index * 100}>
                  <Link className="cg-card group block h-full p-6" href="/resources">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">{category}</p>
                    <h3 className="mt-4 text-2xl font-semibold text-ink">{title}</h3>
                    <p className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-accent">
                      Read resource <FileCode2 className="h-4 w-4 transition group-hover:translate-x-1" aria-hidden />
                    </p>
                  </Link>
                </ScrollReveal>
              ))}
            </div>
          </div>
        </section>

        <CTASection />
      </main>
    </MarketingLayout>
  );
}
