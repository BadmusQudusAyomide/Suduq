import { useEffect, useState } from 'react';
import { Command } from 'cmdk';
import { useNavigate } from 'react-router-dom';
import { FileText, LayoutGrid, Settings, CreditCard, BookOpen } from 'lucide-react';

const COMMANDS = [
  { id: 'home', label: 'Go to projects', icon: LayoutGrid, path: '/suduq-project' },
  { id: 'templates', label: 'Browse templates', icon: FileText, path: '/suduq-project/templates' },
  { id: 'billing', label: 'Billing', icon: CreditCard, path: '/suduq-project/billing' },
  { id: 'pricing', label: 'Pricing', icon: BookOpen, path: '/suduq-project/pricing' },
  { id: 'settings', label: 'Settings', icon: Settings, path: '/suduq-project/settings' }
];

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const handler = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'k') {
        event.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, []);

  return (
    <Command.Dialog
      open={open}
      onOpenChange={setOpen}
      label="Command palette"
      className="fixed left-1/2 top-24 z-[60] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 overflow-hidden rounded-2xl border border-sq-border bg-sq-surface text-sq-text shadow-2xl"
    >
      <Command.Input
        placeholder="Jump to..."
        className="w-full border-b border-sq-border bg-transparent px-4 py-3 text-sm text-sq-text placeholder:text-sq-text-muted focus:outline-none"
      />
      <Command.List className="max-h-80 overflow-y-auto p-2">
        <Command.Empty className="px-3 py-6 text-center text-sm text-sq-text-muted">No results.</Command.Empty>
        {COMMANDS.map((command) => {
          const Icon = command.icon;
          return (
            <Command.Item
              key={command.id}
              onSelect={() => {
                navigate(command.path);
                setOpen(false);
              }}
              className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm text-sq-text data-[selected=true]:bg-sq-surface-2"
            >
              <Icon size={16} />
              {command.label}
            </Command.Item>
          );
        })}
      </Command.List>
    </Command.Dialog>
  );
}
