import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { GraduationCap, LoaderCircle } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input, Label } from '../ui/Input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/Card';
import { useAgentStore } from '../store/useAgentStore';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const login = useAgentStore((s) => s.login);
  const navigate = useNavigate();
  const location = useLocation();

  const handleSubmit = async (event) => {
    event.preventDefault();
    setBusy(true);

    try {
      await login(email, password);
      navigate(location.state?.from || '/suduq-project');
    } catch (error) {
      toast.error(error.message || 'Could not log in.');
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
          <CardTitle>Welcome back</CardTitle>
          <CardDescription>Log in to continue your project.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="space-y-2">
              <Label htmlFor="login-email">Email</Label>
              <Input id="login-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="login-password">Password</Label>
                <Link to="/suduq-project/forgot-password" className="text-xs text-sq-accent hover:underline">
                  Forgot password?
                </Link>
              </div>
              <Input id="login-password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? <LoaderCircle size={16} className="animate-spin" /> : null}
              Log in
            </Button>
          </form>
          <p className="mt-4 text-center text-sm text-sq-text-secondary">
            New here?{' '}
            <Link to="/suduq-project/signup" className="text-sq-accent hover:underline">
              Create an account
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
