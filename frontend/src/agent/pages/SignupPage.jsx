import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { GraduationCap, LoaderCircle } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input, Label } from '../ui/Input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/Card';
import { useAgentStore } from '../store/useAgentStore';

export default function SignupPage() {
  const [form, setForm] = useState({ name: '', email: '', password: '', referralCode: '' });
  const [busy, setBusy] = useState(false);
  const signup = useAgentStore((s) => s.signup);
  const navigate = useNavigate();

  const update = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (form.password.length < 8) {
      toast.error('Password must be at least 8 characters.');
      return;
    }

    setBusy(true);

    try {
      await signup({
        name: form.name || undefined,
        email: form.email,
        password: form.password,
        referralCode: form.referralCode || undefined
      });
      toast.success('Welcome! Check your email to verify your account.');
      navigate('/suduq-project');
    } catch (error) {
      toast.error(error.message || 'Could not create your account.');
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
          <CardTitle>Create your account</CardTitle>
          <CardDescription>Free to start — 1 project, no card needed.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="space-y-2">
              <Label htmlFor="signup-name">Name</Label>
              <Input id="signup-name" value={form.name} onChange={update('name')} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="signup-email">Email</Label>
              <Input id="signup-email" type="email" required value={form.email} onChange={update('email')} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="signup-password">Password</Label>
              <Input id="signup-password" type="password" required minLength={8} value={form.password} onChange={update('password')} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="signup-referral">Referral code (optional)</Label>
              <Input id="signup-referral" value={form.referralCode} onChange={update('referralCode')} />
            </div>
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? <LoaderCircle size={16} className="animate-spin" /> : null}
              Create account
            </Button>
          </form>
          <p className="mt-4 text-center text-sm text-sq-text-secondary">
            Already have an account?{' '}
            <Link to="/suduq-project/login" className="text-sq-accent hover:underline">
              Log in
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
