import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import { agentApi } from '../lib/api';
import PricingPage from './PricingPage';

export default function BillingPage() {
  const [searchParams] = useSearchParams();
  const reference = searchParams.get('reference');
  const [verifying, setVerifying] = useState(Boolean(reference));

  useEffect(() => {
    if (!reference) return;

    agentApi
      .get(`/api/agent/billing/verify/${reference}`)
      .then((result) => {
        if (result.ok) {
          toast.success('Payment confirmed — your credits are ready.');
        } else {
          toast.error(result.message || 'Payment could not be confirmed.');
        }
      })
      .catch(() => toast.error('Could not verify payment.'))
      .finally(() => setVerifying(false));
  }, [reference]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-sq-text">Billing</h1>
        <p className="text-sm text-sq-text-secondary">
          {verifying ? 'Confirming your payment...' : 'Manage your plan and credits below.'}
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">About credits</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-sq-text-secondary">
          Every agent action costs a small number of credits based on size and complexity — a quick rewrite is 1,
          a full chapter review is 10. You will always see what an action costs before a big one runs.
        </CardContent>
      </Card>
      <PricingPage />
    </div>
  );
}
