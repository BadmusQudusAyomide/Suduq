import { useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import { useAgentTheme } from './hooks/useAgentTheme';
import { CommandPalette } from './ui/CommandPalette';

export default function AgentLayout() {
  const { resolved } = useAgentTheme();

  useEffect(() => {
    document.body.dataset.sqAgentTheme = resolved;
    return () => {
      delete document.body.dataset.sqAgentTheme;
    };
  }, [resolved]);

  useEffect(() => {
    const previousTitle = document.title;
    return () => {
      document.title = previousTitle;
    };
  }, []);

  return (
    <div className="sq-agent" data-theme={resolved}>
      <CommandPalette />
      <Outlet />
    </div>
  );
}
