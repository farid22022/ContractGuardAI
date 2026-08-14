import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import { StatusBadge } from '@/components/ui/status-badge';
import { ChangeSeverity } from '@/types';

export function SeverityBadge({ severity }: { severity: ChangeSeverity }) {
  const tone =
    severity === 'CRITICAL' || severity === 'HIGH'
      ? 'red'
      : severity === 'MEDIUM'
        ? 'amber'
        : severity === 'LOW'
          ? 'blue'
          : 'neutral';

  return <StatusBadge tone={tone}>{severity}</StatusBadge>;
}

export function BreakingBadge({ breaking }: { breaking: boolean }) {
  return (
    <StatusBadge tone={breaking ? 'red' : 'green'}>
      <span className="inline-flex items-center gap-1">
        {breaking ? <ShieldAlert className="h-3 w-3" aria-hidden /> : <CheckCircle2 className="h-3 w-3" aria-hidden />}
        {breaking ? 'BREAKING' : 'NON-BREAKING'}
      </span>
    </StatusBadge>
  );
}

export function ChangeIcon({ severity }: { severity: ChangeSeverity }) {
  if (severity === 'CRITICAL' || severity === 'HIGH') {
    return <AlertTriangle className="h-4 w-4 text-red-600" aria-hidden />;
  }
  return <Info className="h-4 w-4 text-blue-600" aria-hidden />;
}
