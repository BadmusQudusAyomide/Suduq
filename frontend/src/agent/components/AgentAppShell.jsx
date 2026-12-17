import { Link, Outlet, useNavigate } from 'react-router-dom';
import { GraduationCap, LogOut, Moon, Settings, Sun, SunMoon } from 'lucide-react';
import { Button, IconButton } from '../ui/Button';
import { Avatar } from '../ui/misc';
import { useAgentStore } from '../store/useAgentStore';
import { useAgentTheme } from '../hooks/useAgentTheme';

const THEME_ICONS = { dark: Moon, light: Sun, system: SunMoon };

export default function AgentAppShell({ children }) {
  const user = useAgentStore((s) => s.user);
  const logout = useAgentStore((s) => s.logout);
  const navigate = useNavigate();
  const { preference, setPreference } = useAgentTheme();
  const ThemeIcon = THEME_ICONS[preference] || SunMoon;

  const cycleTheme = () => {
    const order = ['dark', 'light', 'system'];
    setPreference(order[(order.indexOf(preference) + 1) % order.length]);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/suduq-project');
  };

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-sq-border bg-sq-bg/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link to="/suduq-project" className="flex items-center gap-2 text-sq-text">
            <GraduationCap size={20} className="text-sq-accent" />
            <span className="hidden font-semibold sm:inline">Suduq Project Agent</span>
          </Link>
          <div className="flex items-center gap-2">
            <IconButton label={`Theme: ${preference}`} onClick={cycleTheme}>
              <ThemeIcon size={18} />
            </IconButton>
            <IconButton label="Settings" onClick={() => navigate('/suduq-project/settings')}>
              <Settings size={18} />
            </IconButton>
            {user ? (
              <>
                <Avatar name={user.name || user.email} />
                <Button variant="ghost" size="sm" onClick={handleLogout}>
                  <LogOut size={14} />
                  Log out
                </Button>
              </>
            ) : null}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {children ?? <Outlet />}
      </main>
    </div>
  );
}
