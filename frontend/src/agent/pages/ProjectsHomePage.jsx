import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { FolderKanban, LoaderCircle, Plus } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input, Label, Select } from '../ui/Input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/Card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../ui/Dialog';
import { Badge } from '../ui/Badge';
import { EmptyState, Stepper } from '../ui/misc';
import { agentApi, importProject } from '../lib/api';

const CITATION_STYLES = [
  { value: 'apa7', label: 'APA 7th edition' },
  { value: 'harvard', label: 'Harvard' },
  { value: 'ieee', label: 'IEEE' },
  { value: 'mla', label: 'MLA' },
  { value: 'chicago', label: 'Chicago' }
];

function CreateProjectWizard({ onCreated }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [templates, setTemplates] = useState([]);
  const [busy, setBusy] = useState(false);
  const [startMode, setStartMode] = useState('fresh');
  const [existingFile, setExistingFile] = useState(null);
  const [form, setForm] = useState({
    title: '',
    level: '',
    department: '',
    institution: '',
    topic: '',
    citationStyle: 'apa7',
    deadline: '',
    supervisorName: '',
    templateKey: 'blank',
    existingChapters: [{ title: 'Chapter 1', content: '' }]
  });

  useEffect(() => {
    if (open && !templates.length) {
      agentApi
        .get('/api/agent/projects/templates')
        .then((data) => setTemplates(data.templates))
        .catch(() => setTemplates([]));
    }
  }, [open, templates.length]);

  const update = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));

  const updateExistingChapter = (index, key) => (event) => setForm((prev) => ({
    ...prev,
    existingChapters: prev.existingChapters.map((chapter, chapterIndex) => chapterIndex === index ? { ...chapter, [key]: event.target.value } : chapter)
  }));

  const addExistingChapter = () => setForm((prev) => ({
    ...prev,
    existingChapters: [...prev.existingChapters, { title: `Chapter ${prev.existingChapters.length + 1}`, content: '' }]
  }));

  const handleCreate = async () => {
    if (!form.title.trim()) {
      toast.error('Give your project a title first.');
      return;
    }
    if (startMode === 'existing' && !existingFile && !form.existingChapters.some((chapter) => chapter.title.trim() && chapter.content.trim())) {
      toast.error('Add the title and text for at least one existing chapter.');
      return;
    }

    setBusy(true);

    try {
      const result = existingFile
        ? await importProject(existingFile, { ...form, existingChapters: undefined, deadline: form.deadline || undefined })
        : await agentApi.post('/api/agent/projects', { ...form, existingChapters: startMode === 'existing' ? form.existingChapters.filter((chapter) => chapter.title.trim() || chapter.content.trim()) : undefined, deadline: form.deadline || undefined });
      const { project } = result;
      toast.success('Project created');
      if (existingFile && result.reviewWarnings?.length) toast.info(result.reviewWarnings[0]);
      setOpen(false);
      onCreated(project);
    } catch (error) {
      toast.error(error.message || 'Could not create the project.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus size={16} />
          New project
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Create a project</DialogTitle>
        </DialogHeader>
        <Stepper steps={['Basics', 'Template']} current={step} />
        <div className="mt-4 space-y-4">
          {step === 0 ? (
            <>
              <div className="space-y-2">
                <Label htmlFor="wizard-title">Project title</Label>
                <Input id="wizard-title" value={form.title} onChange={update('title')} placeholder="e.g. Effects of Social Media on..." />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="wizard-level">Level</Label>
                  <Select id="wizard-level" value={form.level} onChange={update('level')}>
                    <option value="">Select</option>
                    <option value="HND">HND</option>
                    <option value="BSc">BSc</option>
                    <option value="MSc">MSc</option>
                    <option value="PhD">PhD</option>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="wizard-citation">Citation style</Label>
                  <Select id="wizard-citation" value={form.citationStyle} onChange={update('citationStyle')}>
                    {CITATION_STYLES.map((style) => (
                      <option key={style.value} value={style.value}>
                        {style.label}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="wizard-department">Department</Label>
                  <Input id="wizard-department" value={form.department} onChange={update('department')} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="wizard-institution">Institution</Label>
                  <Input id="wizard-institution" value={form.institution} onChange={update('institution')} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="wizard-deadline">Deadline</Label>
                  <Input id="wizard-deadline" type="date" value={form.deadline} onChange={update('deadline')} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="wizard-supervisor">Supervisor (optional)</Label>
                  <Input id="wizard-supervisor" value={form.supervisorName} onChange={update('supervisorName')} />
                </div>
              </div>
              <Button className="w-full" onClick={() => setStep(1)} disabled={!form.title.trim()}>
                Next: choose how to begin
              </Button>
            </>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                {[['fresh', 'Start a new project', 'Use a guided chapter outline.'], ['existing', 'Continue existing work', 'Paste chapters you already wrote.']].map(([mode, title, description]) => (
                  <button key={mode} type="button" onClick={() => setStartMode(mode)} className={`rounded-xl border p-4 text-left transition-colors ${startMode === mode ? 'border-sq-accent bg-sq-accent/10' : 'border-sq-border hover:bg-sq-surface-2'}`}>
                    <p className="font-medium text-sq-text">{title}</p>
                    <p className="mt-1 text-xs text-sq-text-secondary">{description}</p>
                  </button>
                ))}
              </div>
              {startMode === 'fresh' ? <div className="grid gap-2">
                {templates.map((template) => (
                  <button key={template.key} type="button" onClick={() => setForm((prev) => ({ ...prev, templateKey: template.key }))} className={`rounded-xl border p-3 text-left transition-colors ${form.templateKey === template.key ? 'border-sq-accent bg-sq-accent/10' : 'border-sq-border hover:bg-sq-surface-2'}`}>
                    <p className="font-medium text-sq-text">{template.label}</p>
                    <p className="text-xs text-sq-text-secondary">{template.description}</p>
                    <Badge variant="muted" className="mt-1">{template.chapterCount} chapters</Badge>
                  </button>
                ))}
              </div> : <div className="space-y-3">
                <p className="text-sm text-sq-text-secondary">Upload your existing report, or paste selected chapters. The agent will keep the text editable and continue from where you stopped.</p>
                <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-sq-accent/60 bg-sq-accent/5 px-4 text-center hover:bg-sq-accent/10">
                  <span className="font-medium text-sq-text">{existingFile ? existingFile.name : 'Upload your existing document'}</span>
                  <span className="mt-1 text-xs text-sq-text-secondary">PDF, DOCX, TXT, or Markdown · up to 15 MB</span>
                  <input type="file" accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown" className="sr-only" onChange={(event) => setExistingFile(event.target.files?.[0] || null)} />
                </label>
                {existingFile ? <p className="text-xs text-sq-text-muted">The document will be split into editable chapters automatically when headings such as “Chapter 1” are found. You can upload a replacement file before creating the project.</p> : <>
                  {form.existingChapters.map((chapter, index) => <div key={index} className="space-y-2 rounded-xl border border-sq-border p-3">
                    <Input value={chapter.title} onChange={updateExistingChapter(index, 'title')} placeholder="Chapter title" aria-label={`Chapter ${index + 1} title`} />
                    <textarea value={chapter.content} onChange={updateExistingChapter(index, 'content')} placeholder="Paste your existing chapter text here..." aria-label={`Chapter ${index + 1} content`} className="min-h-32 w-full rounded-xl border border-sq-border bg-sq-surface px-3 py-2 text-sm text-sq-text placeholder:text-sq-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sq-accent" />
                  </div>)}
                  <Button type="button" variant="outline" onClick={addExistingChapter}>Add another chapter</Button>
                </>}
              </div>}
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setStep(0)}>
                  Back
                </Button>
                <Button className="flex-1" onClick={handleCreate} disabled={busy}>
                  {busy ? <LoaderCircle size={16} className="animate-spin" /> : null}
                  Create project
                </Button>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function ProjectsHomePage() {
  const [projects, setProjects] = useState(null);
  const navigate = useNavigate();

  const load = () => {
    agentApi
      .get('/api/agent/projects')
      .then((data) => setProjects(data.projects))
      .catch(() => setProjects([]));
  };

  useEffect(load, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-sq-text">Your projects</h1>
          <p className="text-sm text-sq-text-secondary">Pick up where you left off, or start something new.</p>
        </div>
        <CreateProjectWizard onCreated={(project) => navigate(`/suduq-project/p/${project.id}`)} />
      </div>

      {projects === null ? (
        <p className="text-sm text-sq-text-muted">Loading...</p>
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description="Create your first project to get an outline, a reference list, and an agent ready to help."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
            <Card key={project.id} className="cursor-pointer hover:border-sq-accent" onClick={() => navigate(`/suduq-project/p/${project.id}`)}>
              <CardHeader>
                <Badge variant="outline" className="w-fit">
                  {project.level || 'Project'}
                </Badge>
                <CardTitle className="text-base">{project.title}</CardTitle>
                <CardDescription>{project.department || 'No department set'}</CardDescription>
              </CardHeader>
              <CardContent className="flex items-center justify-between text-xs text-sq-text-muted">
                <span>Updated {new Date(project.updated_at).toLocaleDateString()}</span>
                {project.deadline ? <span>Due {new Date(project.deadline).toLocaleDateString()}</span> : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
