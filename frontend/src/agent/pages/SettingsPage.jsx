import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import { Button } from '../ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/Card';
import { useAgentStore } from '../store/useAgentStore';

export default function SettingsPage() {
  const user = useAgentStore((s) => s.user);

  const handleExportAll = () => {
    toast.info('Open a project and use its Export tab to download your data — per-project export is live; a combined account export is planned.');
  };

  const handleDeleteAccount = () => {
    toast.info('Account deletion needs a confirmation flow we have not built yet — ask support for now.');
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-sq-text">Settings</h1>
        <p className="text-sm text-sq-text-secondary">{user?.email}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Privacy</CardTitle>
          <CardDescription>
            Your documents are private, never used to train models, and never shared. Text you submit is processed by
            Groq (the AI provider) to generate responses and is not logged by Suduq.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={handleExportAll}>
            Export my data
          </Button>
          <Button variant="destructive" onClick={handleDeleteAccount}>
            <Trash2 size={14} />
            Delete account
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Referral code</CardTitle>
          <CardDescription>Share your code — you and your friend both get bonus credits.</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-sq-text-secondary">Find your code on the signup confirmation — a dedicated settings view for this is planned.</p>
        </CardContent>
      </Card>
    </div>
  );
}
