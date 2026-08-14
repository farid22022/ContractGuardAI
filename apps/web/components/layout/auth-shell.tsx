import Link from 'next/link';
import { ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';

export function AuthShell({
  title,
  subtitle,
  children
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <main className="min-h-screen bg-surface px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto grid min-h-[calc(100vh-3rem)] max-w-7xl gap-10 lg:grid-cols-[1fr_0.86fr] lg:items-center">
        <section className="hidden lg:block">
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
            <span className="grid h-9 w-9 place-items-center rounded-2xl bg-accent text-white shadow-orange">
              <ShieldCheck className="h-4 w-4" aria-hidden />
            </span>
            ContractGuard AI
          </Link>
          <div className="mt-16 max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-[0.14em] text-accent">Developer reliability workspace</p>
            <h1 className="mt-4 text-6xl font-semibold leading-[0.96] tracking-normal text-ink">
              Catch breaking API changes before they break your app.
            </h1>
            <p className="mt-5 text-lg leading-8 text-muted">
              ContractGuard combines OpenAPI diffing, source impact analysis, local AI repair proposals, validation, and developer review.
            </p>
          </div>

          <div className="mt-10 max-w-2xl rounded-[2rem] border border-line bg-paper p-4 shadow-premium">
            {['Contract analysis', 'Breaking change', 'Affected consumer', 'AI repair', 'Validation'].map((step, index) => (
              <div key={step} className="flex items-center justify-between border-b border-line px-2 py-3 last:border-b-0">
                <div className="flex items-center gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-2xl bg-brand-orange-soft text-xs font-semibold text-accent">
                    {index + 1}
                  </span>
                  <span className="text-sm font-semibold text-ink">{step}</span>
                </div>
                {index === 4 ? (
                  <CheckCircle2 className="h-4 w-4 text-good" aria-hidden />
                ) : (
                  <ArrowRight className="h-4 w-4 text-muted" aria-hidden />
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="grid place-items-center lg:justify-items-end">
          <div className="w-full max-w-md">
            <Link href="/" className="mb-8 inline-flex items-center gap-2 text-sm font-semibold text-ink lg:hidden">
              <span className="grid h-9 w-9 place-items-center rounded-2xl bg-accent text-white shadow-orange">
                <ShieldCheck className="h-4 w-4" aria-hidden />
              </span>
              ContractGuard AI
            </Link>
            <div className="overflow-hidden rounded-[2rem] border border-white/10 bg-night p-2 shadow-premium">
              <div className="px-5 py-6 text-white sm:px-6">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Secure workspace</p>
                <h1 className="mt-3 text-3xl font-semibold tracking-normal">{title}</h1>
                <p className="mt-2 text-sm leading-6 text-white/65">{subtitle}</p>
              </div>
              <div className="rounded-[1.5rem] bg-paper p-5 sm:p-6">
                {children}
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
