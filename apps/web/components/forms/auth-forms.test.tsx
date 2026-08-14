import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import React, { type ReactElement } from 'react';
import { RegisterForm, validateLogin, validateRegister } from './auth-forms';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    replace: vi.fn(),
    push: vi.fn()
  })
}));

function renderWithQueryClient(ui: ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false }
    }
  });

  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

describe('auth form validation', () => {
  it('validates login email and password fields', () => {
    expect(validateLogin({ email: 'bad', password: 'short' })).toEqual({
      email: 'Enter a valid email address.',
      password: 'Password must be at least 8 characters.'
    });
  });

  it('validates registration name and password confirmation', () => {
    expect(
      validateRegister({
        name: '',
        email: 'demo@example.com',
        password: 'secure-password',
        confirmPassword: 'different-password'
      })
    ).toEqual({
      name: 'Name is required.',
      confirmPassword: 'Passwords must match.'
    });
  });

  it('shows client-side errors before submitting registration', async () => {
    renderWithQueryClient(<RegisterForm />);

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'demo@example.com' }
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'secure-password' }
    });
    fireEvent.change(screen.getByLabelText('Confirm Password'), {
      target: { value: 'wrong-password' }
    });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByText('Name is required.')).toBeInTheDocument();
    expect(screen.getByText('Passwords must match.')).toBeInTheDocument();
  });
});
