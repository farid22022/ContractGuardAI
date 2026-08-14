'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { ArrowRight, LogIn, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { useLogin, useRegister } from '@/hooks/use-auth';
import { getErrorMessage } from '@/lib/api';

type LoginFields = {
  email: string;
  password: string;
};

type RegisterFields = LoginFields & {
  name: string;
  confirmPassword: string;
};

type FieldErrors<T> = Partial<Record<keyof T, string>>;

export function validateLogin(values: LoginFields): FieldErrors<LoginFields> {
  const errors: FieldErrors<LoginFields> = {};
  if (!values.email.includes('@')) {
    errors.email = 'Enter a valid email address.';
  }
  if (values.password.length < 8) {
    errors.password = 'Password must be at least 8 characters.';
  }
  return errors;
}

export function validateRegister(values: RegisterFields): FieldErrors<RegisterFields> {
  const errors: FieldErrors<RegisterFields> = validateLogin(values);
  if (!values.name.trim()) {
    errors.name = 'Name is required.';
  }
  if (values.password !== values.confirmPassword) {
    errors.confirmPassword = 'Passwords must match.';
  }
  return errors;
}

export function LoginForm() {
  const router = useRouter();
  const login = useLogin();
  const [values, setValues] = useState<LoginFields>({ email: '', password: '' });
  const [errors, setErrors] = useState<FieldErrors<LoginFields>>({});
  const [apiError, setApiError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setApiError(null);
    const nextErrors = validateLogin(values);
    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    try {
      await login.mutateAsync(values);
      router.replace('/dashboard');
    } catch (error) {
      setApiError(getErrorMessage(error, 'Unable to log in with those credentials.'));
    }
  }

  return (
    <form className="grid gap-4" onSubmit={handleSubmit}>
      {apiError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-danger">
          {apiError}
        </div>
      ) : null}
      <TextField
        label="Email"
        type="email"
        autoComplete="email"
        value={values.email}
        error={errors.email}
        onChange={(event) => setValues((current) => ({ ...current, email: event.target.value }))}
      />
      <TextField
        label="Password"
        type="password"
        autoComplete="current-password"
        value={values.password}
        error={errors.password}
        onChange={(event) => setValues((current) => ({ ...current, password: event.target.value }))}
      />
      <Button
        type="submit"
        variant="primary"
        disabled={login.isPending}
        icon={<LogIn className="h-4 w-4" aria-hidden />}
      >
        {login.isPending ? 'Logging in...' : 'Login'}
      </Button>
      <p className="text-center text-sm text-muted">
        New to ContractGuard?{' '}
        <Link className="font-medium text-accent hover:underline" href="/register">
          Create account
        </Link>
      </p>
    </form>
  );
}

export function RegisterForm() {
  const router = useRouter();
  const register = useRegister();
  const [values, setValues] = useState<RegisterFields>({
    name: '',
    email: '',
    password: '',
    confirmPassword: ''
  });
  const [errors, setErrors] = useState<FieldErrors<RegisterFields>>({});
  const [apiError, setApiError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setApiError(null);
    const nextErrors = validateRegister(values);
    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    try {
      await register.mutateAsync({
        name: values.name,
        email: values.email,
        password: values.password
      });
      router.replace('/dashboard');
    } catch (error) {
      setApiError(getErrorMessage(error, 'Unable to create the account.'));
    }
  }

  return (
    <form className="grid gap-4" onSubmit={handleSubmit}>
      {apiError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-danger">
          {apiError}
        </div>
      ) : null}
      <TextField
        label="Name"
        autoComplete="name"
        value={values.name}
        error={errors.name}
        onChange={(event) => setValues((current) => ({ ...current, name: event.target.value }))}
      />
      <TextField
        label="Email"
        type="email"
        autoComplete="email"
        value={values.email}
        error={errors.email}
        onChange={(event) => setValues((current) => ({ ...current, email: event.target.value }))}
      />
      <TextField
        label="Password"
        type="password"
        autoComplete="new-password"
        hint="Use at least 8 characters."
        value={values.password}
        error={errors.password}
        onChange={(event) => setValues((current) => ({ ...current, password: event.target.value }))}
      />
      <TextField
        label="Confirm Password"
        type="password"
        autoComplete="new-password"
        value={values.confirmPassword}
        error={errors.confirmPassword}
        onChange={(event) =>
          setValues((current) => ({ ...current, confirmPassword: event.target.value }))
        }
      />
      <Button
        type="submit"
        variant="primary"
        disabled={register.isPending}
        icon={<UserPlus className="h-4 w-4" aria-hidden />}
      >
        {register.isPending ? 'Creating account...' : 'Create account'}
      </Button>
      <Link
        className="inline-flex items-center justify-center gap-1 text-sm font-medium text-accent hover:underline"
        href="/login"
      >
        Back to login
        <ArrowRight className="h-3.5 w-3.5" aria-hidden />
      </Link>
    </form>
  );
}
