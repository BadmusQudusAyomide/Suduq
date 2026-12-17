import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { GraduationCap, LoaderCircle } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input, Label } from '../ui/Input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/Card';
import { agentApi } from '../lib/api';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setBusy(true);

    try {
      await agentApi.post('/api/agent/auth/forgot-password', { email });
      setSent(true);
    } catch (error) {
      toast.error(error.message || 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center text-center">
          <Link to="/suduq-project" className="mb-2 flex items-center gap-2 text-sq-text">
            <GraduationCap size={20} className="text-sq-accent" />
            <span className="font-semibold">Suduq Project Agent</span>
          </Link>
          <CardTitle>Reset your password</CardTitle>
          <CardDescription>We will email you a reset link.</CardDescription>
        </CardHeader>
        <CardContent>
          {sent ? (
            <p className="text-center text-sm text-sq-text-secondary">
              If that email has an account, a reset link is on its way. Check your inbox.
            </p>
          ) : (
            <form className="space-y-4" onSubmit={handleSubmit}>
              <div className="space-y-2">
                <Label htmlFor="forgot-email">Email</Label>
                <Input id="forgot-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? <LoaderCircle size={16} className="animate-spin" /> : null}
                Send reset link
              </Button>
            </form>
          )}
          <p className="mt-4 text-center text-sm text-sq-text-secondary">
            <Link to="/suduq-project/login" className="text-sq-accent hover:underline">
              Back to log in
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
