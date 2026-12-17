import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import CharacterCount from '@tiptap/extension-character-count';
import { toast } from 'sonner';
import {
  ArrowLeft,
  BookOpenCheck,
  Check,
  ClipboardList,
  GraduationCap,
  ListChecks,
  LoaderCircle,
  Mic,
  Search,
  Send,
  Sparkles,
  Square
} from 'lucide-react';
import { Button, IconButton } from '../ui/Button';
import { Textarea } from '../ui/Input';
import { Badge } from '../ui/Badge';
import { Skeleton } from '../ui/misc';
import { agentApi, streamAgentChat } from '../lib/api';
import SourcesPanel from '../components/SourcesPanel';
import CitationViewer from '../components/CitationViewer';

const AUTOSAVE_DELAY_MS = 1200;

const QUICK_ACTIONS = [
  { key: 'ask_sources', label: 'Ask my sources', icon: BookOpenCheck },
  { key: 'check_claims', label: 'Check my claims', icon: ListChecks },
  { key: 'review_chapter', label: 'Review this chapter', icon: BookOpenCheck },
  { key: 'check_references', label: 'Check my references', icon: ListChecks },
  { key: 'find_gaps', label: 'Find gaps', icon: Search },
  { key: 'prepare_viva', label: 'Prepare viva questions', icon: Mic },
  { key: 'plan_week', label: 'Plan my week', icon: ClipboardList }
];

const STATUS_DOTS = {
  not_started: 'bg-sq-text-muted',
  drafting: 'bg-sq-warning',
  needs_work: 'bg-sq-danger',
  done: 'bg-sq-success'
};

function OutlineSidebar({ project, chapters, activeChapterId, onSelect }) {
  return (
    <aside className="hidden w-64 shrink-0 border-r border-sq-border p-4 lg:block">
      <Link to="/suduq-project" className="mb-4 flex items-center gap-2 text-sm text-sq-text-secondary hover:text-sq-text">
        <ArrowLeft size={14} />
        All projects
      </Link>
      <p className="mb-1 truncate font-medium text-sq-text">{project.title}</p>
      <p className="mb-4 text-xs text-sq-text-muted">{project.level || 'Project'}</p>
      <nav className="space-y-1">
        {chapters.map((chapter) => (
          <button
            key={chapter.id}
            onClick={() => onSelect(chapter.id)}
            className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm transition-colors ${
              chapter.id === activeChapterId ? 'bg-sq-surface-2 text-sq-text' : 'text-sq-text-secondary hover:bg-sq-surface-2'
            }`}
          >
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${STATUS_DOTS[chapter.status] || STATUS_DOTS.not_started}`} />
            <span className="truncate">{chapter.title}</span>
          </button>
        ))}
      </nav>
    </aside>
  );
}

function AgentPanel({ projectId, activeChapterId, onToolActivity, onCitation }) {
  const [messages, setMessages] = useState([
    { role: 'assistant', content: 'Hi! Ask me to review a chapter, check references, or plan your week.' }
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const controllerRef = useRef(null);
  const scrollRef = useRef(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  const send = useCallback(
    async (message, quickAction) => {
      if (!message.trim() || busy) return;

      setMessages((prev) => [...prev, { role: 'user', content: message }]);
      setInput('');
      setBusy(true);
      setProgress('Thinking...');

      const controller = new AbortController();
      controllerRef.current = controller;

      try {
        const result = await streamAgentChat(
          projectId,
          { message, quickAction, chapterId: activeChapterId },
          {
            signal: controller.signal,
            onEvent: (event) => {
              if (event.type === 'tool_call') {
                setProgress(`Using ${event.name.replace(/_/g, ' ')}...`);
                onToolActivity?.(event.name);
              }
            }
          }
        );

        setMessages((prev) => [...prev, { role: 'assistant', content: result.text, citations: result.citations || [] }]);

        if (result.usedFallback) {
          toast.info('Switched to a backup model due to high demand — your answer is still complete.');
        }
      } catch (error) {
        if (error.name === 'AbortError') {
          setMessages((prev) => [...prev, { role: 'assistant', content: '(Stopped.)' }]);
        } else if (error.status === 429) {
          const minutes = Math.ceil((error.retryAfterSeconds || 60) / 60);
          toast.error(`Too many requests. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`);
        } else if (error.status === 402) {
          toast.error('Not enough credits for this action. Visit Billing to top up.');
        } else {
          toast.error(error.message || 'The agent ran into a problem.');
        }
      } finally {
        setBusy(false);
        setProgress('');
        controllerRef.current = null;
      }
    },
    [projectId, activeChapterId, busy, onToolActivity]
  );

  return (
    <aside className="flex w-full flex-col border-l border-sq-border lg:w-96">
      <div className="flex items-center gap-2 overflow-x-auto border-b border-sq-border p-3">
        {QUICK_ACTIONS.map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.key}
              onClick={() => send(action.label, action.key)}
              disabled={busy}
              className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-sq-border px-3 py-1.5 text-xs text-sq-text-secondary hover:bg-sq-surface-2 disabled:opacity-50"
            >
              <Icon size={12} />
              {action.label}
            </button>
          );
        })}
      </div>
      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
        {messages.map((message, index) => (
          <div
            key={index}
            className={`max-w-[90%] rounded-2xl px-3 py-2 text-sm leading-relaxed ${
              message.role === 'user' ? 'ml-auto bg-sq-accent text-sq-accent-foreground' : 'bg-sq-surface-2 text-sq-text'
            }`}
          >
            {message.content}
            {message.citations?.length ? <div className="mt-3 border-t border-sq-border/50 pt-2"><p className="mb-1 text-[11px] text-sq-text-muted">Evidence</p>{message.citations.map((citation) => <button key={`${citation.documentId}:${citation.pageStart}:${citation.pageEnd}`} type="button" onClick={() => onCitation?.(citation)} className="mr-1 mb-1 inline-flex min-h-11 items-center rounded-full border border-sq-border px-2 text-xs text-sq-accent underline hover:bg-sq-surface-2">{citation.title}, p. {citation.pageStart}{citation.pageEnd !== citation.pageStart ? `–${citation.pageEnd}` : ''}</button>)}</div> : null}
          </div>
        ))}
        {busy ? (
          <div className="flex items-center gap-2 text-xs text-sq-text-muted">
            <LoaderCircle size={14} className="animate-spin" />
            {progress}
          </div>
        ) : null}
      </div>
      <form
        className="flex items-end gap-2 border-t border-sq-border p-3"
        onSubmit={(event) => {
          event.preventDefault();
          send(input);
        }}
      >
        <Textarea
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
              event.preventDefault();
              send(input);
            }
          }}
          placeholder="Ask the agent..."
          className="min-h-[44px] flex-1 resize-none"
        />
        {busy ? (
          <IconButton label="Stop" onClick={() => controllerRef.current?.abort()} variant="destructive">
            <Square size={16} />
          </IconButton>
        ) : (
          <IconButton label="Send" type="submit">
            <Send size={16} />
          </IconButton>
        )}
      </form>
    </aside>
  );
}

export default function WorkspacePage() {
  const { projectId } = useParams();
  const [project, setProject] = useState(null);
  const [chapters, setChapters] = useState([]);
  const [activeChapterId, setActiveChapterId] = useState(null);
  const [saveStatus, setSaveStatus] = useState('saved');
  const [showSources, setShowSources] = useState(false);
  const [citation, setCitation] = useState(null);
  const saveTimerRef = useRef(null);

  const activeChapter = useMemo(() => chapters.find((c) => c.id === activeChapterId), [chapters, activeChapterId]);

  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({ placeholder: 'Start writing this chapter...' }),
      CharacterCount
    ],
    content: '',
    editorProps: {
      attributes: {
        class:
          'sq-editor max-w-none focus:outline-none min-h-[60vh] font-sq-serif text-[17px] leading-[1.7] text-sq-text [&_h1]:text-2xl [&_h1]:font-semibold [&_h1]:mb-3 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:mb-2 [&_h3]:text-lg [&_h3]:font-semibold [&_p]:mb-4 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_blockquote]:border-l-2 [&_blockquote]:border-sq-border [&_blockquote]:pl-4 [&_blockquote]:text-sq-text-secondary'
      }
    },
    onUpdate: ({ editor: instance }) => {
      setSaveStatus('saving');
      try {
        localStorage.setItem(`sq.chapter.${activeChapterId}.backup`, instance.getText());
      } catch {
        // Local backup is best-effort only.
      }

      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(async () => {
        try {
          await agentApi.put(`/api/agent/projects/${projectId}/chapters/${activeChapterId}/content`, {
            contentJson: instance.getJSON(),
            contentText: instance.getText()
          });
          setSaveStatus('saved');
        } catch {
          setSaveStatus('offline');
        }
      }, AUTOSAVE_DELAY_MS);
    }
  });

  useEffect(() => {
    agentApi
      .get(`/api/agent/projects/${projectId}`)
      .then((data) => {
        setProject(data.project);
        setChapters(data.chapters);
        if (data.chapters[0]) setActiveChapterId(data.chapters[0].id);
      })
      .catch(() => toast.error('Could not load this project.'));
  }, [projectId]);

  useEffect(() => {
    if (!editor || !activeChapterId) return;

    agentApi
      .get(`/api/agent/projects/${projectId}/chapters/${activeChapterId}`)
      .then((data) => {
        editor.commands.setContent(data.chapter.content_json || data.chapter.content_text || '');
      })
      .catch(() => {});
  }, [editor, activeChapterId, projectId]);

  if (!project) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Skeleton className="h-10 w-10 rounded-full" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <OutlineSidebar project={project} chapters={chapters} activeChapterId={activeChapterId} onSelect={setActiveChapterId} />

      <main className="flex-1 overflow-y-auto">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-sq-border bg-sq-bg/95 px-6 py-3 backdrop-blur">
          <div className="flex items-center gap-2">
            <GraduationCap size={16} className="text-sq-accent lg:hidden" />
            <p className="font-medium text-sq-text">{activeChapter?.title || 'Select a chapter'}</p>
          </div>
          <div className="flex items-center gap-2"><Button variant="secondary" size="sm" onClick={() => setShowSources(true)}><BookOpenCheck size={14} /> Sources</Button><Badge variant={saveStatus === 'saved' ? 'success' : saveStatus === 'saving' ? 'muted' : 'warning'}>
            {saveStatus === 'saved' ? <Check size={12} /> : <LoaderCircle size={12} className="animate-spin" />}
            {saveStatus === 'saved' ? 'Saved' : saveStatus === 'saving' ? 'Saving' : 'Offline — will retry'}
          </Badge></div>
        </div>
        <div className="mx-auto max-w-[72ch] px-6 py-10">
          {editor ? <EditorContent editor={editor} /> : null}
        </div>
      </main>

      <AgentPanel projectId={projectId} activeChapterId={activeChapterId} onToolActivity={() => {}} onCitation={setCitation} />
      {showSources ? <SourcesPanel projectId={projectId} onClose={() => setShowSources(false)} /> : null}
      {citation ? <CitationViewer projectId={projectId} citation={citation} onClose={() => setCitation(null)} /> : null}
    </div>
  );
}
