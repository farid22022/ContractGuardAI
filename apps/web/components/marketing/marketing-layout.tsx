'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Braces,
  CheckCircle2,
  Code2,
  FileCode2,
  GitBranch,
  GitPullRequest,
  LockKeyhole,
  Menu,
  Network,
  PackageCheck,
  ShieldCheck,
  TestTube2,
  X,
  Zap
} from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

const navItems = [
  { href: '/', label: 'Home' },
  { href: '/solutions', label: 'Solutions' },
  { href: '/resources', label: 'Resources' },
  { href: '/customers', label: 'Customers' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/careers', label: 'Careers' }
];

const footerColumns = [
  ['Product', 'Platform', 'API Monitoring', 'Impact Analysis', 'AI Repair', 'Validation'],
  ['Solutions', 'Backend Teams', 'Frontend Teams', 'Platform Teams', 'Microservices'],
  ['Resources', 'Guides', 'Engineering Notes', 'Reliability Playbooks', 'Demo Project'],
  ['Company', 'Customers', 'Pricing', 'Careers']
];

export function MarketingLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen overflow-x-hidden bg-surface text-ink">
      <ScrollProgress />
      <PublicNavbar />
      <div key={pathname} className="cg-page-enter">
        {children}
      </div>
      <MarketingFooter />
    </div>
  );
}

export function BrandMark({ className, dark = false }: { className?: string; dark?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2 font-semibold', dark ? 'text-white' : 'text-ink', className)}>
      <span className="grid h-9 w-9 place-items-center rounded-2xl bg-accent text-white shadow-orange">
        <ShieldCheck className="h-4 w-4" aria-hidden />
      </span>
      <span>ContractGuard AI</span>
    </span>
  );
}

function ScrollProgress() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const update = () => {
      const available = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(available > 0 ? Math.min(window.scrollY / available, 1) : 0);
    };

    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);

    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return (
    <div className="fixed left-0 right-0 top-0 z-[60] h-[3px] bg-transparent" aria-hidden>
      <div
        className="nav-progress h-full bg-accent"
        style={{ '--scroll-progress': progress } as CSSProperties}
      />
    </div>
  );
}

function PublicNavbar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 16);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  return (
    <header
      className={cn(
        'sticky top-0 z-50 transition-all duration-300',
        scrolled ? 'border-b border-line bg-surface/90 shadow-panel backdrop-blur-xl' : 'border-b border-transparent bg-surface/72'
      )}
    >
      <div className="bg-night px-4 py-2 text-center text-xs font-semibold text-white sm:text-sm">
        <Link className="inline-flex items-center gap-2 text-white/90 transition hover:text-white" href="/solutions">
          ContractGuard AI is local-first by design.
          <ArrowRight className="h-3.5 w-3.5 text-accent" aria-hidden />
        </Link>
      </div>
      <nav
        className={cn(
          'mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 transition-all duration-300 sm:px-6 lg:px-8',
          scrolled ? 'py-2.5' : 'py-4'
        )}
        aria-label="Public navigation"
      >
        <Link href="/" aria-label="ContractGuard AI home">
          <BrandMark />
        </Link>

        <div className="hidden items-center gap-1 rounded-full border border-line/80 bg-paper/88 p-1 shadow-panel lg:flex">
          {navItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'relative rounded-full px-4 py-2 text-sm font-semibold text-muted transition hover:bg-brand-orange-soft hover:text-ink',
                  active && 'bg-brand-orange-soft text-accent'
                )}
              >
                {item.label}
                {active && <span className="absolute bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-accent" aria-hidden />}
              </Link>
            );
          })}
        </div>

        <div className="hidden items-center gap-2 lg:flex">
          <Link className="rounded-full px-4 py-2 text-sm font-semibold text-ink transition hover:bg-brand-orange-soft hover:text-accent" href="/login">
            Log in
          </Link>
          <PrimaryLink href="/register">Get started</PrimaryLink>
        </div>

        <button
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-paper text-ink lg:hidden"
          type="button"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
        </button>
      </nav>

      {open && (
        <div className="border-t border-line bg-paper px-4 py-4 shadow-soft lg:hidden">
          <div className="grid gap-1">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'rounded-2xl px-3 py-3 text-sm font-semibold text-muted hover:bg-brand-orange-soft hover:text-ink',
                  pathname === item.href && 'bg-brand-orange-soft text-accent'
                )}
                onClick={() => setOpen(false)}
              >
                {item.label}
              </Link>
            ))}
          </div>
          <div className="mt-4 grid gap-2">
            <Link className="rounded-full border border-line px-4 py-3 text-center text-sm font-semibold text-ink" href="/login">
              Log in
            </Link>
            <Link className="rounded-full bg-accent px-4 py-3 text-center text-sm font-semibold text-white shadow-orange" href="/register">
              Get started
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}

export function MarketingFooter() {
  return (
    <footer className="bg-night text-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:px-8">
        <div>
          <BrandMark dark />
          <h2 className="mt-10 max-w-3xl text-4xl font-semibold tracking-normal sm:text-5xl">
            Contract changes should not be surprises.
          </h2>
          <p className="mt-5 max-w-2xl text-base leading-7 text-white/65">
            Detect the break. Find the impact. Validate the repair. Keep developers in control.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <PrimaryLink href="/register">Get started</PrimaryLink>
            <SecondaryDarkLink href="/solutions">Explore ContractGuard</SecondaryDarkLink>
          </div>
        </div>
        <div className="grid gap-8 sm:grid-cols-2">
          {footerColumns.map(([title, ...items]) => (
            <div key={title}>
              <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-accent">{title}</h3>
              <div className="mt-4 grid gap-2">
                {items.map((item) => (
                  <span key={item} className="text-sm text-white/62 transition hover:text-accent">
                    {item}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="border-t border-white/10 px-4 py-5 text-center text-sm text-white/45">
        Copyright ContractGuard AI
      </div>
    </footer>
  );
}

export function ScrollReveal({
  children,
  className,
  delay = 0
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) {
      return;
    }

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.16, rootMargin: '0px 0px -8% 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={cn('scroll-reveal', visible && 'is-visible', className)}
      style={{ '--reveal-delay': `${delay}ms` } as CSSProperties}
    >
      {children}
    </div>
  );
}

export function OrangeHighlight({ children }: { children: ReactNode }) {
  return <span className="orange-underline text-accent">{children}</span>;
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = 'left',
  tone = 'light',
  className
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: string;
  align?: 'left' | 'center';
  tone?: 'light' | 'dark' | 'orange';
  className?: string;
}) {
  const isDark = tone === 'dark' || tone === 'orange';

  return (
    <div className={cn('max-w-3xl', align === 'center' && 'mx-auto text-center', className)}>
      {eyebrow && (
        <p className={cn('text-sm font-semibold uppercase tracking-[0.14em]', isDark ? 'text-white/70' : 'text-accent')}>
          {eyebrow}
        </p>
      )}
      <h2 className={cn('mt-3 text-4xl font-semibold tracking-normal sm:text-5xl lg:text-6xl', isDark ? 'text-white' : 'text-ink')}>
        {title}
      </h2>
      {description && <p className={cn('mt-5 text-base leading-7 sm:text-lg', isDark ? 'text-white/68' : 'text-muted')}>{description}</p>}
    </div>
  );
}

export function PrimaryLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link
      className={cn(
        'group inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-white shadow-orange transition duration-200 hover:-translate-y-0.5 hover:bg-brand-orange-dark active:translate-y-0',
        className
      )}
      href={href}
    >
      {children}
      <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" aria-hidden />
    </Link>
  );
}

export function SecondaryLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link
      className={cn(
        'inline-flex min-h-11 items-center justify-center rounded-full border border-line bg-paper px-5 text-sm font-semibold text-ink transition hover:-translate-y-0.5 hover:border-accent hover:text-accent active:translate-y-0',
        className
      )}
      href={href}
    >
      {children}
    </Link>
  );
}

function SecondaryDarkLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      className="inline-flex min-h-11 items-center justify-center rounded-full border border-white/18 px-5 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:border-accent hover:text-accent"
      href={href}
    >
      {children}
    </Link>
  );
}

export function CTASection({
  title = 'Ship API changes with confidence.',
  description = 'Detect the break. Find the impact. Validate the repair.',
  primaryLabel = 'Get started',
  secondaryLabel = 'Explore ContractGuard',
  secondaryHref = '/solutions'
}: {
  title?: string;
  description?: string;
  primaryLabel?: string;
  secondaryLabel?: string;
  secondaryHref?: string;
}) {
  return (
    <section className="px-4 py-20 sm:px-6 lg:px-8">
      <ScrollReveal>
        <div className="relative mx-auto overflow-hidden rounded-[2rem] bg-night px-6 py-14 text-white shadow-premium sm:px-10 lg:max-w-7xl lg:px-14">
          <div className="absolute -right-12 -top-12 h-44 w-44 rounded-full bg-accent/22 blur-2xl" aria-hidden />
          <div className="absolute bottom-8 right-12 hidden h-20 w-20 rounded-full border border-accent/35 lg:block" aria-hidden />
          <div className="relative grid gap-8 lg:grid-cols-[1.2fr_auto] lg:items-center">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.14em] text-accent">Ready when you are</p>
              <h2 className="mt-3 max-w-3xl text-4xl font-semibold tracking-normal sm:text-6xl">{title}</h2>
              <p className="mt-5 max-w-2xl text-base leading-7 text-white/70">{description}</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <PrimaryLink href="/register">{primaryLabel}</PrimaryLink>
              <SecondaryDarkLink href={secondaryHref}>{secondaryLabel}</SecondaryDarkLink>
            </div>
          </div>
        </div>
      </ScrollReveal>
    </section>
  );
}

export function FeatureCard({
  eyebrow,
  title,
  description,
  children,
  icon,
  className,
  tone = 'light'
}: {
  eyebrow: string;
  title: string;
  description: string;
  children?: ReactNode;
  icon?: ReactNode;
  className?: string;
  tone?: 'light' | 'dark' | 'orange';
}) {
  const dark = tone === 'dark';
  const orange = tone === 'orange';

  return (
    <article
      className={cn(
        'cg-card p-6',
        dark && 'border-white/10 bg-brand-charcoal text-white',
        orange && 'border-orange-200 bg-brand-orange-soft',
        className
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <p className={cn('text-xs font-semibold uppercase tracking-[0.14em]', dark ? 'text-accent' : 'text-accent')}>{eyebrow}</p>
        {icon && <span className={cn('grid h-10 w-10 place-items-center rounded-2xl', dark ? 'bg-white/8 text-accent' : 'bg-brand-orange-soft text-accent')}>{icon}</span>}
      </div>
      <h3 className={cn('mt-4 text-2xl font-semibold tracking-normal', dark ? 'text-white' : 'text-ink')}>{title}</h3>
      <p className={cn('mt-3 text-sm leading-6', dark ? 'text-white/65' : 'text-muted')}>{description}</p>
      {children && <div className="mt-6">{children}</div>}
    </article>
  );
}

export function WorkflowStrip({ steps }: { steps: string[] }) {
  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      {steps.map((step, index) => (
        <div key={step} className="pipeline-node rounded-[1.5rem] border border-white/28 bg-white/88 p-5 shadow-panel" style={{ '--item-delay': `${index * 140}ms` } as CSSProperties}>
          <span className="text-xs font-semibold text-accent">0{index + 1}</span>
          <p className="mt-2 text-lg font-semibold text-ink">{step}</p>
        </div>
      ))}
    </div>
  );
}

export function ArrowLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link className="group inline-flex items-center gap-2 text-sm font-semibold text-accent hover:text-brand-orange-dark" href={href}>
      {children}
      <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" aria-hidden />
    </Link>
  );
}

export function CodeDiff({ before, after }: { before: string; after: string }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-white/10 bg-night p-4 font-mono text-xs leading-6 shadow-panel">
      <p className="diff-line whitespace-nowrap text-red-200">- {before}</p>
      <p className="diff-line diff-line-new whitespace-nowrap text-emerald-200">+ {after}</p>
    </div>
  );
}

export function ProductMockup({ compact = false }: { compact?: boolean }) {
  return <ContractDiffMockup compact={compact} />;
}

export function ContractDiffMockup({ compact = false }: { compact?: boolean }) {
  return (
    <div className={cn('hero-product-card rounded-[2rem] border border-line bg-paper p-3 shadow-premium', compact && 'hero-product-card')}>
      <div className="overflow-hidden rounded-[1.55rem] border border-line bg-white">
        <div className="flex items-center justify-between border-b border-line bg-brand-offwhite px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-2xl bg-night text-accent">
              <ShieldCheck className="h-4 w-4" aria-hidden />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">ContractGuard AI</p>
              <p className="text-sm font-semibold text-ink">Customer API v1.4 {'->'} v1.5</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full bg-brand-orange-soft px-3 py-1 text-xs font-semibold text-accent">
            <span className="h-2 w-2 rounded-full bg-accent agent-pulse" aria-hidden />
            Live
          </span>
        </div>
        <div className={cn('grid gap-4 p-4', compact ? 'lg:grid-cols-1' : 'lg:grid-cols-[1fr_0.95fr]')}>
          <div className="grid gap-4">
            <MockStep icon={<AlertTriangle className="h-4 w-4" aria-hidden />} title="Breaking change" badge="Removed field">
              <div className="rounded-2xl bg-brand-orange-soft p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Response field</p>
                <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3 font-mono text-sm">
                  <span className="rounded-xl bg-white px-3 py-2 text-ink">email</span>
                  <ArrowRight className="h-4 w-4 text-accent" aria-hidden />
                  <span className="rounded-xl bg-white px-3 py-2 text-ink">primaryEmail</span>
                </div>
              </div>
            </MockStep>
            <MockStep icon={<FileCode2 className="h-4 w-4" aria-hidden />} title="Affected consumer" badge="Profile.tsx:42">
              <div className="rounded-2xl bg-night p-4 font-mono text-xs leading-6 text-white">
                <p className="text-white/45">Customer Frontend</p>
                <p><span className="text-white/35">42</span> const email = response.email;</p>
              </div>
            </MockStep>
          </div>
          <div className="grid gap-4">
            <MockStep icon={<Bot className="h-4 w-4" aria-hidden />} title="AI repair" badge="Local agent">
              <CodeDiff before="response.email" after="response.primaryEmail" />
            </MockStep>
            <MockStep icon={<PackageCheck className="h-4 w-4" aria-hidden />} title="Validation" badge="Ready for review">
              <div className="grid gap-2 text-sm">
                {['TypeScript', 'Tests', 'Pact'].map((item) => (
                  <div key={item} className="flex items-center justify-between rounded-2xl border border-line bg-brand-offwhite px-3 py-2">
                    <span>{item}</span>
                    <CheckCircle2 className="h-4 w-4 text-good" aria-hidden />
                  </div>
                ))}
              </div>
              <PrimaryLink className="mt-4 min-h-10 px-4" href="/register">Create draft PR</PrimaryLink>
            </MockStep>
          </div>
        </div>
      </div>
    </div>
  );
}

function MockStep({
  icon,
  title,
  badge,
  children
}: {
  icon: ReactNode;
  title: string;
  badge: string;
  children: ReactNode;
}) {
  return (
    <article className="mockup-step rounded-[1.5rem] border border-line bg-paper p-4 shadow-panel">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="grid h-9 w-9 place-items-center rounded-2xl bg-night text-accent">{icon}</span>
          <h3 className="text-sm font-semibold text-ink">{title}</h3>
        </div>
        <span className="rounded-full border border-line bg-white px-2.5 py-1 text-xs font-semibold text-muted">{badge}</span>
      </div>
      {children}
    </article>
  );
}

export function ImpactAnalysisMockup() {
  return (
    <div className="cg-card overflow-hidden p-5">
      <div className="flex items-center justify-between border-b border-line pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Impact analyzer</p>
          <h3 className="mt-1 text-xl font-semibold text-ink">Consumer dependency map</h3>
        </div>
        <Network className="h-5 w-5 text-accent" aria-hidden />
      </div>
      <div className="mt-5 grid gap-3">
        {[
          ['Customer API', 'email removed', 'Provider'],
          ['Customer Frontend', 'Profile.tsx:42', 'Consumer'],
          ['Billing Portal', 'AccountView.ts:18', 'Consumer']
        ].map(([title, detail, badge], index) => (
          <div key={title} className="pr-row flex items-center justify-between rounded-2xl border border-line bg-brand-offwhite px-4 py-3" style={{ '--item-delay': `${index * 160}ms` } as CSSProperties}>
            <div>
              <p className="font-semibold text-ink">{title}</p>
              <p className="text-sm text-muted">{detail}</p>
            </div>
            <span className="rounded-full bg-brand-orange-soft px-3 py-1 text-xs font-semibold text-accent">{badge}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AgentMockup() {
  const steps = ['Analyzing contract...', 'Inspecting consumer code...', 'Generating repair...', 'Running validation...', 'Validation passed'];

  return (
    <div className="rounded-[2rem] border border-white/12 bg-brand-charcoal p-5 text-white shadow-premium">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-accent text-white shadow-orange">
            <Bot className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <p className="font-semibold">ContractGuard Agent</p>
            <p className="text-sm text-white/50">Local Ollama workflow</p>
          </div>
        </div>
        <span className="rounded-full border border-accent/35 bg-accent/12 px-3 py-1 text-xs font-semibold text-accent">Active</span>
      </div>
      <div className="mt-6 grid gap-3">
        {steps.map((step, index) => (
          <div key={step} className="agent-status flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3" style={{ '--item-delay': `${index * 320}ms` } as CSSProperties}>
            {index === steps.length - 1 ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-300" aria-hidden />
            ) : (
              <span className="h-2.5 w-2.5 rounded-full bg-accent agent-pulse" aria-hidden />
            )}
            <span className="text-sm text-white/75">{step}</span>
          </div>
        ))}
      </div>
      <div className="mt-5 rounded-2xl bg-night p-4">
        <CodeDiff before="const email = response.email;" after="const email = response.primaryEmail;" />
      </div>
    </div>
  );
}

export function ValidationPipeline() {
  const steps = ['AI Patch', 'Security', 'Docker', 'TypeScript', 'Tests', 'Pact', 'Build', 'Passed'];

  return (
    <div className="cg-card pipeline-track relative overflow-hidden p-5">
      <div className="relative grid gap-3">
        {steps.map((step, index) => {
          const done = index < steps.length - 1;
          return (
            <div
              key={step}
              className={cn(
                'pipeline-node relative z-10 flex items-center justify-between rounded-2xl border bg-paper px-4 py-3',
                index === steps.length - 1 ? 'border-green-200 bg-green-50' : 'border-line'
              )}
              style={{ '--item-delay': `${index * 160}ms` } as CSSProperties}
            >
              <div className="flex items-center gap-3">
                <span className={cn('grid h-9 w-9 place-items-center rounded-2xl', done ? 'bg-brand-orange-soft text-accent' : 'bg-green-100 text-good')}>
                  {done ? <TestTube2 className="h-4 w-4" aria-hidden /> : <CheckCircle2 className="h-4 w-4" aria-hidden />}
                </span>
                <span className="font-semibold text-ink">{step}</span>
              </div>
              <span className={cn('text-xs font-semibold', done ? 'text-accent' : 'text-good')}>{done ? 'Checked' : 'PASS'}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function PullRequestMockup() {
  return (
    <div className="cg-card overflow-hidden p-0">
      <div className="border-b border-line bg-brand-offwhite px-5 py-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">GitHub draft PR</p>
            <h3 className="mt-1 text-xl font-semibold text-ink">Fix Customer API email field usage</h3>
          </div>
          <GitPullRequest className="h-5 w-5 text-accent" aria-hidden />
        </div>
      </div>
      <div className="grid gap-3 p-5">
        {[
          ['Branch', 'contractguard/fix-primary-email'],
          ['Changed files', 'Profile.tsx, AccountView.ts'],
          ['Checks', 'TypeScript, Tests, Pact, Build'],
          ['Review', 'Waiting for developer approval']
        ].map(([label, value], index) => (
          <div key={label} className="pr-row flex items-center justify-between rounded-2xl border border-line bg-paper px-4 py-3" style={{ '--item-delay': `${index * 150}ms` } as CSSProperties}>
            <span className="text-sm font-semibold text-muted">{label}</span>
            <span className="text-right text-sm font-semibold text-ink">{value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function HumanApprovalMockup() {
  return (
    <div className="grid gap-4 rounded-[2rem] border border-line bg-paper p-5 shadow-premium">
      <div className="flex items-center justify-between rounded-2xl bg-brand-orange-soft px-4 py-3">
        <span className="text-sm font-semibold text-accent">Repair proposal</span>
        <LockKeyhole className="h-4 w-4 text-accent" aria-hidden />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-line bg-brand-offwhite p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">AI proposes</p>
          <p className="mt-3 text-sm leading-6 text-ink">Replace removed response.email reads with response.primaryEmail.</p>
        </div>
        <div className="rounded-2xl border border-line bg-brand-offwhite p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">You decide</p>
          <p className="mt-3 text-sm leading-6 text-ink">Approve, reject, or review the draft PR before anything merges.</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-3" aria-hidden>
        <span className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-white shadow-orange">Approve</span>
        <span className="rounded-full border border-line px-4 py-2 text-sm font-semibold text-ink">Reject</span>
      </div>
    </div>
  );
}

export function MiniArchitectureMap() {
  const items: Array<{ label: string; Icon: typeof Braces }> = [
    { label: 'Diff', Icon: Braces },
    { label: 'Scan', Icon: Code2 },
    { label: 'Agent', Icon: Bot },
    { label: 'Validate', Icon: PackageCheck }
  ];

  return (
    <div className="cg-card p-5">
      <div className="grid gap-3 md:grid-cols-4">
        {items.map(({ label, Icon }, index) => {
          return (
            <div key={label} className="relative rounded-2xl border border-line bg-brand-offwhite p-4 text-center">
              <Icon className="mx-auto h-5 w-5 text-accent" aria-hidden />
              <p className="mt-2 text-sm font-semibold text-ink">{label}</p>
              {index < 3 && <ArrowRight className="absolute -right-4 top-1/2 hidden h-5 w-5 -translate-y-1/2 text-accent md:block" aria-hidden />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function IconBadge({ children }: { children: ReactNode }) {
  return <span className="grid h-11 w-11 place-items-center rounded-2xl bg-brand-orange-soft text-accent">{children}</span>;
}

export const marketingIcons = {
  AlertTriangle,
  Bot,
  Braces,
  CheckCircle2,
  Code2,
  FileCode2,
  GitBranch,
  GitPullRequest,
  Network,
  PackageCheck,
  ShieldCheck,
  TestTube2,
  Zap
};
