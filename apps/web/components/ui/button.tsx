import { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: ReactNode;
};

const variants = {
  primary: 'border-accent bg-accent text-white shadow-orange hover:bg-brand-orange-dark',
  secondary: 'border-line bg-paper text-ink hover:border-accent hover:bg-brand-orange-soft hover:text-accent',
  ghost: 'border-transparent bg-transparent text-muted hover:bg-brand-orange-soft hover:text-ink',
  danger: 'border-danger bg-danger text-white shadow-panel hover:bg-red-700'
};

export function Button({
  children,
  className,
  variant = 'secondary',
  icon,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex min-h-10 items-center justify-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition hover:-translate-y-0.5 active:translate-y-0 disabled:cursor-not-allowed disabled:translate-y-0 disabled:opacity-60',
        variants[variant],
        className
      )}
      {...props}
    >
      {icon}
      {children}
    </button>
  );
}
