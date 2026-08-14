import { AuthShell } from '@/components/layout/auth-shell';
import { LoginForm } from '@/components/forms/auth-forms';

export default function LoginPage() {
  return (
    <AuthShell
      title="Log in"
      subtitle="Use your local ContractGuard account to continue to the developer dashboard."
    >
      <LoginForm />
    </AuthShell>
  );
}
