import { CheckCircle2, CircleAlert, CircleHelp } from 'lucide-react';
import { StatusBadge } from '@/components/ui/status-badge';
import { ImpactConfidence } from '@/types';

export function ConfidenceBadge({ confidence }: { confidence: ImpactConfidence }) {
  const Icon = confidence === 'HIGH' ? CheckCircle2 : confidence === 'MEDIUM' ? CircleAlert : CircleHelp;
  const tone = confidence === 'HIGH' ? 'green' : confidence === 'MEDIUM' ? 'amber' : 'red';

  return (
    <StatusBadge tone={tone}>
      <span className="inline-flex items-center gap-1">
        <Icon className="h-3.5 w-3.5" aria-hidden />
        {confidence} CONFIDENCE
      </span>
    </StatusBadge>
  );
}
