import { useEffect, useRef, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { agentApi } from '../lib/api';
import { IconButton } from '../ui/Button';
import { Skeleton } from '../ui/misc';

export default function CitationViewer({ projectId, citation, onClose }) {
  const closeRef = useRef(null);
  const [source, setSource] = useState(null);
  const [passages, setPassages] = useState([]);
  useEffect(() => {
    closeRef.current?.focus();
    const onKeyDown = (event) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKeyDown);
    Promise.all([
      agentApi.get(`/api/agent/projects/${projectId}/sources/${citation.documentId}`),
      agentApi.get(`/api/agent/projects/${projectId}/sources/${citation.documentId}/passages?pageStart=${Math.max(1, citation.pageStart - 1)}&pageEnd=${citation.pageEnd + 1}`)
    ]).then(([sourceData, passageData]) => { setSource(sourceData.source); setPassages(passageData.passages); }).catch(() => {});
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [citation, onClose, projectId]);
  return <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="Source passage">
    <section className="max-h-[88vh] w-full overflow-y-auto rounded-t-2xl border border-sq-border bg-sq-bg p-5 sm:max-w-2xl sm:rounded-2xl">
      <div className="mb-4 flex items-start justify-between gap-4"><div><p className="font-semibold text-sq-text">{source?.title || citation.title}</p><p className="text-xs text-sq-text-muted">{source?.authors?.join?.(', ') || 'Author metadata unavailable'} {source?.year ? `· ${source.year}` : ''} · page {citation.pageStart}{citation.pageEnd !== citation.pageStart ? `–${citation.pageEnd}` : ''}</p></div><IconButton ref={closeRef} label="Close source passage" onClick={onClose}><X size={18} /></IconButton></div>
      {!passages.length ? <Skeleton className="h-32 w-full" /> : <div className="space-y-3">{passages.map((passage) => <article key={passage.id} className={`rounded-lg border p-3 ${passage.page_start <= citation.pageStart && passage.page_end >= citation.pageEnd ? 'border-sq-accent bg-sq-surface-2' : 'border-sq-border'}`}><p className="mb-1 text-xs font-medium text-sq-accent">Page {passage.page_start}{passage.page_end !== passage.page_start ? `–${passage.page_end}` : ''}</p><p className="whitespace-pre-wrap text-sm leading-relaxed text-sq-text">{passage.text}</p></article>)}</div>}
      <a className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm text-sq-accent underline" href={`/api/agent/projects/${projectId}/sources/${citation.documentId}`} target="_blank" rel="noreferrer">Open source record <ExternalLink size={14} /></a>
    </section>
  </div>;
}
