import { useEffect, useState } from 'react';
import { Stat } from '../ui/misc';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import { agentApi } from '../lib/api';

export default function AdminPage() {
  const [overview, setOverview] = useState(null);
  const [actions, setActions] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    agentApi.get('/api/agent/admin/overview').then(setOverview).catch((err) => setError(err.message));
    agentApi.get('/api/agent/admin/top-actions').then((data) => setActions(data.actions)).catch(() => {});
  }, []);

  if (error) {
    return <p className="text-sm text-sq-danger">{error}</p>;
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-sq-text">Admin overview</h1>
      <p className="text-xs text-sq-text-muted">Document contents are never shown here — counts and metadata only.</p>

      {overview ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Total users" value={overview.totalUsers} />
          <Stat label="Active (7 days)" value={overview.activeUsersLast7Days} />
          <Stat label="Revenue" value={`₦${overview.revenueNgn.toLocaleString()}`} />
          <Stat label="Credits consumed" value={overview.creditsConsumed} />
          <Stat label="Failed payments" value={overview.failedPayments} />
        </div>
      ) : (
        <p className="text-sm text-sq-text-muted">Loading...</p>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Top agent actions</CardTitle>
        </CardHeader>
        <CardContent>
          {actions?.length ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-sq-text-muted">
                  <th className="pb-2">Action</th>
                  <th className="pb-2">Runs</th>
                  <th className="pb-2">Credits</th>
                </tr>
              </thead>
              <tbody>
                {actions.map((row) => (
                  <tr key={row.action} className="border-t border-sq-border">
                    <td className="py-2 text-sq-text">{row.action}</td>
                    <td className="py-2 text-sq-text-secondary">{row.runs}</td>
                    <td className="py-2 text-sq-text-secondary">{row.credits}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-sm text-sq-text-muted">No agent activity yet.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
