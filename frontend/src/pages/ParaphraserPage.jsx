import { useEffect, useRef, useState } from 'react';
import {
  Clipboard,
  Copy,
  Download,
  LoaderCircle,
  Redo2,
  RefreshCw,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  Upload,
  X
} from 'lucide-react';
import { toast } from 'sonner';
import ToolShell from '../components/ToolShell';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Badge } from '../components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '../components/ui/dialog';
import { cn, copyToClipboard } from '../lib/utils';
import { countText } from '../lib/text-utils';
import { computeStats, diffWords, splitSentences } from '../lib/paraphrase-utils';
import {
  fetchParaphraseMeta,
  fetchSentenceAlternatives,
  paraphraseStream,
  pingHealth
} from '../lib/paraphraseApi';
import { useParaphraseHistory } from '../hooks/useParaphraseHistory';

function formatRetryAfter(seconds) {
  if (!seconds || seconds < 60) {
    return 'a few seconds';
  }

  const minutes = Math.ceil(seconds / 60);
  return `${minutes} minute${minutes === 1 ? '' : 's'}`;
}

const DEFAULT_MAX_WORDS = 5000;
const MAX_KEEP_WORDS = 30;

const modes = [
  { value: 'standard', label: 'Standard' },
  { value: 'fluent', label: 'Fluent' },
  { value: 'formal', label: 'Formal' },
  { value: 'simple', label: 'Simple' },
  { value: 'shorten', label: 'Shorten' },
  { value: 'expand', label: 'Expand' }
];

const tones = [
  { value: 'neutral', label: 'Neutral' },
  { value: 'academic', label: 'Academic' },
  { value: 'casual', label: 'Casual' },
  { value: 'professional', label: 'Professional' },
  { value: 'creative', label: 'Creative' }
];

const strengthLevels = ['light', 'medium', 'heavy'];

const SAMPLE_TEXT =
  "Artificial intelligence is changing the way people write, research, and communicate online. " +
  "According to (Smith, 2023), more than 60% of professionals now use some form of AI-assisted " +
  "writing tool at work. These tools can speed up drafting, but they do not replace careful editing " +
  "or fact-checking. Critics such as Lee [1] argue that over-reliance on automated rewriting can " +
  "erode a writer's own voice over time.";

const faqItems = [
  {
    question: 'What does the Paraphraser do?',
    answer:
      'It rewrites your text with different wording, tone, or sentence structure while keeping the original meaning, facts, numbers, names, and citations intact.'
  },
  {
    question: 'Is my text stored anywhere?',
    answer:
      'The server never logs the text you submit. Your rewrite history is saved only in this browser (localStorage), not on our servers, and you can clear or disable it at any time.'
  },
  {
    question: "What's the length limit?",
    answer: `Up to ${DEFAULT_MAX_WORDS.toLocaleString()} words per request. Longer text is split into chunks and rewritten piece by piece.`
  },
  {
    question: 'Which languages are supported?',
    answer:
      'The tool keeps your text in its original language by default rather than translating it, so most languages the underlying model understands should work.'
  },
  {
    question: 'Will this bypass AI-detection tools?',
    answer:
      "No. It rewrites for clarity and style only. It does not guarantee any particular result with AI detectors, and you should always follow your school's or employer's AI policy."
  }
];

function ModeChips({ value, onChange, disabled }) {
  return (
    <div
      className="flex gap-2 overflow-x-auto pb-1"
      role="radiogroup"
      aria-label="Paraphrase mode"
    >
      {modes.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          disabled={disabled}
          onClick={() => onChange(option.value)}
          className={cn(
            'min-h-11 shrink-0 whitespace-nowrap rounded-full border px-4 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
            value === option.value
              ? 'border-primary bg-primary text-primary-foreground'
              : 'hover:bg-accent hover:text-accent-foreground'
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function StrengthSlider({ value, onChange, disabled }) {
  const index = strengthLevels.indexOf(value);

  return (
    <div className="space-y-2">
      <input
        type="range"
        min={0}
        max={2}
        step={1}
        value={index}
        disabled={disabled}
        onChange={(event) => onChange(strengthLevels[Number(event.target.value)])}
        className="h-2 w-full cursor-pointer accent-primary disabled:cursor-not-allowed"
        aria-label="Rewrite strength"
      />
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>Light</span>
        <span>Medium</span>
        <span>Heavy</span>
      </div>
    </div>
  );
}

function KeepWordsInput({ words, onAdd, onRemove, disabled }) {
  const [draft, setDraft] = useState('');

  const commit = () => {
    const value = draft.trim();

    if (!value) {
      return;
    }

    onAdd(value);
    setDraft('');
  };

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input
          value={draft}
          disabled={disabled || words.length >= MAX_KEEP_WORDS}
          placeholder="Type a word or phrase and press Enter"
          className="min-w-0 flex-1"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ',') {
              event.preventDefault();
              commit();
            }
          }}
        />
        <Button
          type="button"
          variant="outline"
          className="min-h-11 shrink-0"
          onClick={commit}
          disabled={disabled || words.length >= MAX_KEEP_WORDS}
        >
          Add
        </Button>
      </div>
      {words.length ? (
        <div className="flex flex-wrap gap-2">
          {words.map((word) => (
            <Badge key={word} variant="secondary" className="gap-1 pr-1">
              {word}
              <button
                type="button"
                onClick={() => onRemove(word)}
                aria-label={`Remove ${word} from keep list`}
                className="rounded-full p-0.5 hover:bg-background/60"
              >
                <X size={12} />
              </button>
            </Badge>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">Words or phrases listed here will never be changed.</p>
      )}
    </div>
  );
}

function OutputView({ output, busy, onSentenceClick }) {
  if (!output) {
    return (
      <div className="grid min-h-[260px] place-items-center rounded-md border border-dashed bg-muted/20 p-4 text-center text-sm text-muted-foreground">
        The rewritten text will appear here.
      </div>
    );
  }

  const paragraphs = output.split(/\n{2,}/).filter((part) => part.trim());

  return (
    <div
      className="min-h-[260px] space-y-3 rounded-md border bg-background p-3 text-sm leading-7"
      aria-live="polite"
    >
      {paragraphs.map((paragraph, pIndex) => (
        <p key={pIndex}>
          {splitSentences(paragraph).map((sentence, sIndex) => (
            <button
              key={sIndex}
              type="button"
              disabled={busy}
              onClick={() => onSentenceClick(sentence)}
              title="Click for alternative phrasings"
              className="rounded px-0.5 text-left transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:hover:bg-transparent"
            >
              {sentence}{' '}
            </button>
          ))}
        </p>
      ))}
    </div>
  );
}

function DiffView({ diff }) {
  if (diff === null) {
    return (
      <div className="grid min-h-[260px] place-items-center rounded-md border bg-muted/20 p-4 text-center text-sm text-muted-foreground">
        This text is too long to compare word-by-word.
      </div>
    );
  }

  if (!diff.length) {
    return (
      <div className="grid min-h-[260px] place-items-center rounded-md border bg-muted/20 p-4 text-center text-sm text-muted-foreground">
        Rewrite some text to see what changed.
      </div>
    );
  }

  return (
    <div className="min-h-[260px] rounded-md border bg-background p-3 text-sm leading-7" aria-live="polite">
      {diff.map((part, index) => {
        if (part.type === 'equal') {
          return <span key={index}>{part.text} </span>;
        }

        if (part.type === 'added') {
          return (
            <span key={index} className="rounded bg-green-500/15 px-0.5 text-green-700">
              {part.text}{' '}
            </span>
          );
        }

        return (
          <span key={index} className="rounded bg-red-500/15 px-0.5 text-red-700 line-through">
            {part.text}{' '}
          </span>
        );
      })}
    </div>
  );
}

function StatBlock({ label, value }) {
  return (
    <div className="rounded-md border bg-muted/20 px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm font-semibold text-foreground">{value}</p>
    </div>
  );
}

export default function ParaphraserPage() {
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [mode, setMode] = useState('standard');
  const [strength, setStrength] = useState('medium');
  const [tone, setTone] = useState('neutral');
  const [keepWords, setKeepWords] = useState([]);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [flaggedChunks, setFlaggedChunks] = useState([]);
  const [compareView, setCompareView] = useState('rewritten');
  const [meta, setMeta] = useState(null);
  const [sentenceDialog, setSentenceDialog] = useState({ open: false, sentence: '', alternatives: [], loading: false });

  const controllerRef = useRef(null);
  const wakeTimerRef = useRef(null);
  const fileInputRef = useRef(null);
  const versionsRef = useRef([]);
  const versionIndexRef = useRef(-1);
  const [, forceRerender] = useState(0);

  const { history, enabled: historyEnabled, addEntry, clearHistory, setEnabled: setHistoryEnabled } =
    useParaphraseHistory();

  const maxWords = meta?.limits?.maxWords || DEFAULT_MAX_WORDS;

  useEffect(() => {
    const wakeTimer = window.setTimeout(() => {
      toast.info('Waking up the server, this can take up to a minute on first use.', { id: 'suduq-wake-up' });
    }, 3000);

    pingHealth().finally(() => window.clearTimeout(wakeTimer));

    fetchParaphraseMeta()
      .then(setMeta)
      .catch(() => setMeta(null));
  }, []);

  useEffect(() => {
    const metaDescriptionTag = document.querySelector('meta[name="description"]');
    const previousTitle = document.title;
    const previousDescription = metaDescriptionTag?.getAttribute('content');

    document.title = 'Paraphraser | Suduq';
    metaDescriptionTag?.setAttribute(
      'content',
      'Rewrite text instantly in different tones and styles while keeping citations, numbers, and quotes intact.'
    );

    return () => {
      document.title = previousTitle;
      if (previousDescription) {
        metaDescriptionTag?.setAttribute('content', previousDescription);
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      controllerRef.current?.abort();
      window.clearTimeout(wakeTimerRef.current);
    };
  }, []);

  const pushVersion = (text) => {
    const trimmed = versionsRef.current.slice(0, versionIndexRef.current + 1);
    versionsRef.current = [...trimmed, text];
    versionIndexRef.current = versionsRef.current.length - 1;
    forceRerender((n) => n + 1);
  };

  const undo = () => {
    if (versionIndexRef.current <= 0) {
      return;
    }

    versionIndexRef.current -= 1;
    setOutput(versionsRef.current[versionIndexRef.current]);
    forceRerender((n) => n + 1);
  };

  const redo = () => {
    if (versionIndexRef.current >= versionsRef.current.length - 1) {
      return;
    }

    versionIndexRef.current += 1;
    setOutput(versionsRef.current[versionIndexRef.current]);
    forceRerender((n) => n + 1);
  };

  const canUndo = versionIndexRef.current > 0;
  const canRedo = versionIndexRef.current < versionsRef.current.length - 1;

  const runRewrite = async (sourceText) => {
    const text = sourceText ?? input;

    if (!text.trim()) {
      toast.error('Enter some text to rewrite first.');
      return;
    }

    const wordCount = countText(text).words;

    if (wordCount > maxWords) {
      toast.error(`Text is too long. Please keep it under ${maxWords.toLocaleString()} words.`);
      return;
    }

    const controller = new AbortController();
    controllerRef.current = controller;
    setBusy(true);
    setOutput('');
    setProgress({ current: 0, total: 0 });
    setFlaggedChunks([]);

    wakeTimerRef.current = window.setTimeout(() => {
      toast.info('Waking up the server, this can take up to a minute on first use.', { id: 'suduq-wake-up' });
    }, 3000);

    try {
      const payload = { text, mode, strength, tone, keepWords };
      const result = await paraphraseStream(payload, {
        signal: controller.signal,
        onChunk: (data) => {
          setOutput((prev) => prev + data.text);
          setProgress({ current: data.chunk, total: data.total });
        }
      });

      setOutput(result.output);
      setFlaggedChunks(result.flaggedChunks || []);
      pushVersion(result.output);
      addEntry({ mode, strength, tone, input: text, output: result.output });

      if (result.flaggedChunks?.length) {
        toast.warning('Some citations were kept as the original to stay safe.');
      } else {
        toast.success('Text rewritten');
      }
    } catch (error) {
      if (error.name === 'AbortError') {
        toast('Rewrite stopped.');
      } else if (error.status === 429) {
        toast.error(`Too many requests. Try again in ${formatRetryAfter(error.retryAfterSeconds)}.`);
      } else if (error.status === 503) {
        toast.error('The paraphraser is busy right now. Please try again in a moment.');
      } else if (error.status === 400) {
        toast.error(error.message);
      } else if (error.status === 500) {
        toast.error('The paraphraser is not configured yet. Try again later.');
      } else {
        toast.error(error.message || 'Something went wrong. Please try again.');
      }
    } finally {
      window.clearTimeout(wakeTimerRef.current);
      setBusy(false);
      setProgress({ current: 0, total: 0 });
      controllerRef.current = null;
    }
  };

  const handleStop = () => {
    controllerRef.current?.abort();
  };

  const handleClear = () => {
    setInput('');
    setOutput('');
    setFlaggedChunks([]);
  };

  const handleCopy = async () => {
    if (!output) {
      return;
    }

    const copiedOk = await copyToClipboard(output);

    if (!copiedOk) {
      toast.error('Could not copy automatically. Select the text and copy it manually.');
      return;
    }

    setCopied(true);
    toast.success('Copied to clipboard');
    window.setTimeout(() => setCopied(false), 1200);
  };

  const handleDownload = () => {
    if (!output) {
      return;
    }

    const blob = new Blob([output], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'suduq-paraphrased.txt';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  const handleUseAsInput = () => {
    if (!output) {
      return;
    }

    setInput(output);
    setOutput('');
    setFlaggedChunks([]);
  };

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      setInput((prev) => (prev ? `${prev}\n\n${text}` : text));
    } catch {
      toast.error('Clipboard access was blocked. Paste directly into the box instead.');
    }
  };

  const handleFile = (file) => {
    if (!file) {
      return;
    }

    if (!file.name.toLowerCase().endsWith('.txt') && file.type !== 'text/plain') {
      toast.error('Only .txt files are supported.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => setInput(String(reader.result || ''));
    reader.onerror = () => toast.error('Could not read that file.');
    reader.readAsText(file);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    handleFile(event.dataTransfer.files?.[0]);
  };

  const handleInputKeyDown = (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      runRewrite();
    }
  };

  const addKeepWord = (word) => {
    if (keepWords.length >= MAX_KEEP_WORDS) {
      toast.error(`You can keep up to ${MAX_KEEP_WORDS} words.`);
      return;
    }

    if (keepWords.includes(word)) {
      return;
    }

    setKeepWords((prev) => [...prev, word]);
  };

  const removeKeepWord = (word) => {
    setKeepWords((prev) => prev.filter((item) => item !== word));
  };

  const handleSentenceClick = async (sentence) => {
    setSentenceDialog({ open: true, sentence, alternatives: [], loading: true });

    try {
      const result = await fetchSentenceAlternatives({ sentence, mode, tone });
      setSentenceDialog({ open: true, sentence, alternatives: result.alternatives || [], loading: false });
    } catch (error) {
      if (error.status === 429) {
        toast.error(`Too many requests. Try again in ${formatRetryAfter(error.retryAfterSeconds)}.`);
      } else if (error.status === 503) {
        toast.error('The paraphraser is busy right now. Please try again in a moment.');
      } else {
        toast.error('Could not generate alternatives right now.');
      }
      setSentenceDialog({ open: false, sentence: '', alternatives: [], loading: false });
    }
  };

  const applyAlternative = (alternative) => {
    setOutput((prev) => prev.replace(sentenceDialog.sentence, alternative));
    pushVersion(output.replace(sentenceDialog.sentence, alternative));
    setSentenceDialog({ open: false, sentence: '', alternatives: [], loading: false });
  };

  const handleLoadHistoryEntry = (entry) => {
    setInput(entry.input);
    setOutput(entry.output);
    setMode(entry.mode);
    setStrength(entry.strength);
    setTone(entry.tone || 'neutral');
  };

  const inputStats = computeStats(input);
  const outputStats = computeStats(output);
  const diff = compareView === 'changes' ? diffWords(input, output) : null;

  return (
    <div className="space-y-4">
      <ToolShell
        categoryLabel="Text tools"
        title="Paraphraser"
        description="Rewrite text with a different tone, structure, or length while keeping the meaning intact."
        rightTitle="Rewritten text"
        rightDescription="Result from the paraphraser"
        rightHeaderAction={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11"
              onClick={() => setCompareView((prev) => (prev === 'rewritten' ? 'changes' : 'rewritten'))}
              disabled={!output}
            >
              {compareView === 'rewritten' ? 'Show changes' : 'Show rewritten'}
            </Button>
            <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={handleCopy} disabled={!output}>
              <Copy size={14} />
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
        }
        leftChildren={
          <form className="space-y-6" onSubmit={(event) => event.preventDefault()}>
            <div
              className="space-y-2"
              onDragOver={(event) => event.preventDefault()}
              onDrop={handleDrop}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="paraphrase-input">Input</Label>
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" variant="ghost" size="sm" className="min-h-11" onClick={handlePasteFromClipboard}>
                    <Clipboard size={14} />
                    Paste
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="min-h-11"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload size={14} />
                    Upload .txt
                  </Button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".txt,text/plain"
                    className="hidden"
                    onChange={(event) => handleFile(event.target.files?.[0])}
                  />
                </div>
              </div>
              <Textarea
                id="paraphrase-input"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="Paste or type the text you want to paraphrase, or drop a .txt file here..."
                className="min-h-[220px]"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span className={inputStats.words > maxWords ? 'font-medium text-destructive' : ''}>
                  {inputStats.words.toLocaleString()} / {maxWords.toLocaleString()} words &middot;{' '}
                  {inputStats.characters.toLocaleString()} characters
                </span>
                {!input ? (
                  <button type="button" className="underline-offset-2 hover:underline" onClick={() => setInput(SAMPLE_TEXT)}>
                    Try sample text
                  </button>
                ) : null}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Mode</Label>
              <ModeChips value={mode} onChange={setMode} disabled={busy} />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="paraphrase-tone">Tone</Label>
                <select
                  id="paraphrase-tone"
                  disabled={busy}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50"
                  value={tone}
                  onChange={(event) => setTone(event.target.value)}
                >
                  {tones.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <Label>Strength</Label>
                <StrengthSlider value={strength} onChange={setStrength} disabled={busy} />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Keep these words unchanged</Label>
              <KeepWordsInput words={keepWords} onAdd={addKeepWord} onRemove={removeKeepWord} disabled={busy} />
            </div>

            <div className="sticky bottom-0 z-10 -mx-6 -mb-6 flex flex-wrap items-center gap-3 border-t bg-card/95 px-6 py-4 backdrop-blur">
              {!busy ? (
                <Button type="button" className="min-h-11" onClick={() => runRewrite()}>
                  <Sparkles size={16} />
                  Rewrite
                  <span className="hidden text-xs opacity-70 sm:inline">(Ctrl/Cmd + Enter)</span>
                </Button>
              ) : (
                <Button type="button" variant="destructive" className="min-h-11" onClick={handleStop}>
                  <Square size={16} />
                  Stop
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={handleClear}
                disabled={busy || (!input && !output)}
              >
                <Trash2 size={16} />
                Clear
              </Button>
              <div className="flex items-center gap-1" aria-live="polite">
                {busy ? (
                  <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                    <LoaderCircle className="animate-spin" size={14} />
                    {progress.total
                      ? `Rewriting part ${progress.current} of ${progress.total}...`
                      : 'Rewriting...'}
                  </span>
                ) : null}
              </div>
            </div>
          </form>
        }
        rightChildren={
          <div className="space-y-4">
            {compareView === 'rewritten' ? (
              <OutputView output={output} busy={busy} onSentenceClick={handleSentenceClick} />
            ) : (
              <DiffView diff={diff} />
            )}

            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={handleDownload} disabled={!output}>
                <Download size={14} />
                Download .txt
              </Button>
              <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={handleUseAsInput} disabled={!output}>
                <RefreshCw size={14} />
                Use as input
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-11"
                onClick={() => runRewrite()}
                disabled={busy || !input}
              >
                Regenerate
              </Button>
              <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={undo} disabled={!canUndo}>
                <Undo2 size={14} />
                Undo
              </Button>
              <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={redo} disabled={!canRedo}>
                <Redo2 size={14} />
                Redo
              </Button>
            </div>

            {flaggedChunks.length ? (
              <p className="rounded-md border border-yellow-500/40 bg-yellow-500/10 px-3 py-2 text-xs text-yellow-700">
                Some citations, numbers, or quotes could not be safely rewritten and were kept exactly as the
                original in part(s) {flaggedChunks.join(', ')}.
              </p>
            ) : null}

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <StatBlock label="Words before" value={inputStats.words} />
              <StatBlock label="Words after" value={outputStats.words} />
              <StatBlock label="Avg. sentence length" value={outputStats.avgSentenceLength || '-'} />
              <StatBlock
                label="Readability"
                value={output ? `${outputStats.readability.score} (${outputStats.readability.label})` : '-'}
              />
            </div>
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold">History</h3>
              <p className="text-xs text-muted-foreground">
                Your last {history.length ? history.length : 0} rewrites, saved only on this device.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={clearHistory} disabled={!history.length}>
                Clear history
              </Button>
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={historyEnabled}
                  onChange={(event) => setHistoryEnabled(event.target.checked)}
                  className="h-3.5 w-3.5"
                />
                Save history
              </label>
            </div>
          </div>
          <div className="mt-3 space-y-2">
            {history.length ? (
              history.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => handleLoadHistoryEntry(entry)}
                  className="block w-full rounded-md border px-3 py-2 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium">{entry.input.slice(0, 60) || 'Untitled'}</span>
                    <Badge variant="outline" className="shrink-0">
                      {entry.mode}
                    </Badge>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {new Date(entry.timestamp).toLocaleString()}
                  </span>
                </button>
              ))
            ) : (
              <p className="rounded-md border border-dashed px-3 py-4 text-center text-sm text-muted-foreground">
                Rewrites you run will show up here.
              </p>
            )}
          </div>
        </div>

        <div className="rounded-xl border bg-card p-4">
          <h3 className="text-sm font-semibold">FAQ</h3>
          <div className="mt-3 space-y-3">
            {faqItems.map((item) => (
              <div key={item.question}>
                <p className="text-sm font-medium text-foreground">{item.question}</p>
                <p className="text-sm text-muted-foreground">{item.answer}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        Rewrites text for clarity and style. It does not guarantee any result with AI detectors. Follow your
        institution's AI policy.
      </p>

      <Dialog open={sentenceDialog.open} onOpenChange={(open) => setSentenceDialog((prev) => ({ ...prev, open }))}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Alternative phrasings</DialogTitle>
            <DialogDescription>Pick a version to replace the original sentence.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <p className="rounded-md border bg-muted/20 px-3 py-2 text-sm text-muted-foreground">
              {sentenceDialog.sentence}
            </p>
            {sentenceDialog.loading ? (
              <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
                <LoaderCircle className="animate-spin" size={16} />
                Generating alternatives...
              </div>
            ) : (
              <div className="space-y-2">
                {sentenceDialog.alternatives.map((alternative, index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() => applyAlternative(alternative)}
                    className="block w-full rounded-md border px-3 py-2 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground"
                  >
                    {alternative}
                  </button>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
