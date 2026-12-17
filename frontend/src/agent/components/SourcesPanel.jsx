import { useEffect, useRef, useState } from 'react';
import { FileText, LoaderCircle, Search, Trash2, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { agentApi, uploadSources } from '../lib/api';
import { Button, IconButton } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { Input, Textarea } from '../ui/Input';

function statusLabel(source) {
  if (source.status === 'processing') return 'Processing';
  if (source.status === 'queued') return 'Queued';
  if (source.status === 'failed') return `Failed: ${source.error_message || 'try again'}`;
  return 'Ready';
}

export default function SourcesPanel({ projectId, onClose }) {
  const [sources, setSources] = useState([]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const inputRef = useRef(null);
  const load = () => agentApi.get(`/api/agent/projects/${projectId}/sources`).then((data) => setSources(data.sources));
  useEffect(() => { load().catch(() => toast.error('Could not load sources.')); }, [projectId]);
  useEffect(() => {
    const timer = window.setInterval(() => load().catch(() => {}), 3000);
    return () => window.clearInterval(timer);
  }, [projectId]);
  const upload = async (event) => {
    try { await uploadSources(projectId, event.target.files); await load(); toast.success('Source upload queued.'); }
    catch (error) { toast.error(error.message); }
    event.target.value = '';
  };
  const search = async (event) => {
    event.preventDefault();
    if (!query.trim()) return;
    try { const data = await agentApi.post(`/api/agent/projects/${projectId}/sources/search`, { query }); setResults(data.results); }
    catch (error) { toast.error(error.message); }
  };
  const remove = async (source) => {
    if (!window.confirm(`Delete “${source.title}” and its indexed passages?`)) return;
    await agentApi.delete(`/api/agent/projects/${projectId}/sources/${source.id}`); setSources((prev) => prev.filter((item) => item.id !== source.id));
  };
  return <section className="fixed inset-0 z-50 overflow-y-auto bg-sq-bg p-4 sm:p-8" aria-label="Sources">
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 flex items-center justify-between"><div><p className="text-xl font-semibold text-sq-text">Sources</p><p className="text-sm text-sq-text-muted">Upload papers and notes. Answers cite exact pages.</p></div><IconButton label="Close sources" onClick={onClose}><X size={18} /></IconButton></div>
      <div className="mb-6 flex flex-wrap gap-3"><input ref={inputRef} type="file" multiple accept=".pdf,.docx,.txt,.md,application/pdf" className="hidden" onChange={upload} /><Button onClick={() => inputRef.current?.click()}><Upload size={16} /> Upload sources</Button><form onSubmit={search} className="flex min-w-[240px] flex-1 gap-2"><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search my sources..." /><Button type="submit" variant="secondary"><Search size={16} /> Search</Button></form></div>
      <p className="mb-3 text-xs text-sq-text-muted">If no embeddings key is configured, search still works in keyword-only mode.</p>
      <div className="grid gap-3 md:grid-cols-2">{sources.map((source) => <article key={source.id} className="rounded-xl border border-sq-border bg-sq-surface p-4"><div className="flex items-start justify-between gap-3"><div className="flex min-w-0 gap-3"><FileText className="mt-1 shrink-0 text-sq-accent" size={18} /><div className="min-w-0"><p className="truncate font-medium text-sq-text">{source.title}</p><p className="text-xs text-sq-text-muted">{source.file_name} {source.page_count ? `· ${source.page_count} pages` : ''}</p></div></div><IconButton label={`Delete ${source.title}`} onClick={() => remove(source)}><Trash2 size={16} /></IconButton></div><div className="mt-3 flex items-center gap-2"><Badge variant={source.status === 'ready' ? 'success' : source.status === 'failed' ? 'danger' : 'muted'}>{source.status === 'processing' ? <LoaderCircle size={12} className="animate-spin" /> : null}{statusLabel(source)}</Badge>{source.year ? <span className="text-xs text-sq-text-muted">{source.year}</span> : null}</div></article>)}</div>
      {results.length ? <div className="mt-8"><p className="mb-3 font-medium text-sq-text">Passages</p>{results.map((result) => <div key={result.id} className="mb-3 rounded-xl border border-sq-border p-4"><p className="text-xs text-sq-accent">{result.title}, p. {result.page_start}{result.page_end !== result.page_start ? `–${result.page_end}` : ''}</p><p className="mt-2 text-sm leading-relaxed text-sq-text">{result.snippet}</p></div>)}</div> : null}
    </div>
  </section>;
}
