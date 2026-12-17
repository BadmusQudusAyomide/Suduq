import { useEffect } from 'react';
import { useAgentStore } from '../store/useAgentStore';
import { Skeleton } from '../ui/misc';
import AgentAppShell from '../components/AgentAppShell';
import LandingPage from './LandingPage';
import ProjectsHomePage from './ProjectsHomePage';

export default function HomePage() {
  const { user, authChecked, checkAuth } = useAgentStore();

  useEffect(() => {
    if (!authChecked) {
      checkAuth();
    }
  }, [authChecked, checkAuth]);

  if (!authChecked) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-6">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  return user ? (
    <AgentAppShell>
      <ProjectsHomePage />
    </AgentAppShell>
  ) : (
    <LandingPage />
  );
}
