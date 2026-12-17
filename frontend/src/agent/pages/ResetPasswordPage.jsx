import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { GraduationCap, LoaderCircle } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input, Label } from '../ui/Input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/Card';
import { agentApi } from '../lib/api';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!token) {
      toast.error('This reset link is missing its token.');
      return;
    }

    setBusy(true);

    try {
      await agentApi.post('/api/agent/auth/reset-password', { token, password });
      toast.success('Password updated. Please log in.');
      navigate('/suduq-project/login');
    } catch (error) {
      toast.error(error.message || 'Could not reset your password.');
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
          <CardTitle>Set a new password</CardTitle>
          <CardDescription>Choose something you have not used before.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="space-y-2">
              <Label htmlFor="reset-password">New password</Label>
              <Input id="reset-password" type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <Button type="submit" className="w-full" disabled={busy || !token}>
              {busy ? <LoaderCircle size={16} className="animate-spin" /> : null}
              Update password
            </Button>
            {!token ? <p className="text-center text-xs text-sq-danger">This link is missing a token.</p> : null}
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
