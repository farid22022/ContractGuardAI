import { AuthShell } from '@/components/layout/auth-shell';
import { RegisterForm } from '@/components/forms/auth-forms';

export default function RegisterPage() {
  return (
    <AuthShell
      title="Create account"
      subtitle="Register a local account. Passwords are stored as secure hashes on the API server."
    >
      <RegisterForm />
    </AuthShell>
  );
}
