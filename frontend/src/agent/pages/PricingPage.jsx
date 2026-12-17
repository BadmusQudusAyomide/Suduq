import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Check } from 'lucide-react';
import { Button } from '../ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { agentApi } from '../lib/api';

export default function PricingPage() {
  const [data, setData] = useState(null);

  useEffect(() => {
    agentApi.get('/api/agent/billing/plans').then(setData).catch(() => setData({ plans: [], creditPacks: [] }));
  }, []);

  const startCheckout = async (kind, key) => {
    try {
      const { authorizationUrl } = await agentApi.post(`/api/agent/billing/checkout/${kind}/${key}`);
      window.location.href = authorizationUrl;
    } catch (error) {
      toast.error(error.message || 'Could not start checkout.');
    }
  };

  if (!data) {
    return <p className="text-sm text-sq-text-muted">Loading...</p>;
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-sq-text">Pricing</h1>
        <p className="text-sm text-sq-text-secondary">
          {data.configured ? 'Secure checkout via Paystack.' : 'Payments are not configured on this server yet — checkout will not work until PAYSTACK_SECRET_KEY is set.'}
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {data.plans.map((plan) => (
          <Card key={plan.key}>
            <CardHeader>
              <CardTitle>{plan.label}</CardTitle>
              <p className="pt-1 text-2xl font-semibold text-sq-text">
                {plan.priceNgn ? `₦${plan.priceNgn.toLocaleString()}` : 'Free'}
              </p>
            </CardHeader>
            <CardContent className="space-y-3">
              <ul className="space-y-1.5 text-sm text-sq-text-secondary">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2">
                    <Check size={14} className="mt-0.5 shrink-0 text-sq-success" />
                    {feature}
                  </li>
                ))}
              </ul>
              {plan.priceNgn ? (
                <Button className="w-full" onClick={() => startCheckout('plan', plan.key)}>
                  Choose plan
                </Button>
              ) : (
                <Badge variant="muted">Default plan</Badge>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <div>
        <h2 className="mb-3 text-lg font-semibold text-sq-text">Credit top-ups</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {data.creditPacks.map((pack) => (
            <Card key={pack.key}>
              <CardContent className="flex items-center justify-between p-5">
                <div>
                  <p className="font-medium text-sq-text">{pack.label}</p>
                  <p className="text-sm text-sq-text-secondary">{pack.credits} credits</p>
                </div>
                <Button variant="outline" onClick={() => startCheckout('pack', pack.key)}>
                  ₦{pack.priceNgn.toLocaleString()}
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
