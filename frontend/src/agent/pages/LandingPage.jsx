import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpenCheck,
  Check,
  FileCheck2,
  GraduationCap,
  ListTree,
  MessageSquareText,
  Mic,
  ShieldCheck,
  Sparkles
} from 'lucide-react';
import { Button } from '../ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { agentApi } from '../lib/api';

const FEATURES = [
  {
    icon: ListTree,
    title: 'Plan your whole project',
    description: 'Start from a Nigerian 5-chapter, IMRaD, software, or dissertation template with guidance built into every section.'
  },
  {
    icon: MessageSquareText,
    title: 'A coach, not a ghostwriter',
    description: 'Ask it to review, rewrite a paragraph, or find gaps — every change is a suggestion you approve, never an auto-edit.'
  },
  {
    icon: BookOpenCheck,
    title: 'References you can trust',
    description: 'Every citation is checked against Crossref/OpenAlex. The agent never invents a source — if it can’t find one, it says so.'
  },
  {
    icon: Mic,
    title: 'Defense and viva prep',
    description: 'Get likely examiner questions, practice a mock viva, and generate a slide outline from your actual chapters.'
  },
  {
    icon: FileCheck2,
    title: 'Export when you’re ready',
    description: 'DOCX, PDF, and Markdown export, plus a one-page AI-use disclosure you can hand your supervisor.'
  },
  {
    icon: ShieldCheck,
    title: 'Built around academic honesty',
    description: 'No fabricated citations or results, no promises about beating AI detectors — just real editing help.'
  }
];

const FAQ = [
  {
    q: 'Will this write my project for me?',
    a: 'No. It plans, coaches, reviews, and suggests edits you approve. You stay the author of your own work.'
  },
  {
    q: 'Can it make up references?',
    a: 'No — every citation it suggests is checked against free scholarly databases (Crossref, OpenAlex) first. If it can’t verify a source, it tells you instead of guessing.'
  },
  {
    q: 'Will my project pass an AI detector?',
    a: 'We don’t make that claim, and you shouldn’t rely on any tool for that. Follow your institution’s AI policy — this tool is for planning, coaching, and editing.'
  },
  {
    q: 'Is my document private?',
    a: 'Yes. Your documents are yours — not used to train models, not shared with anyone, and you can export or delete everything at any time.'
  },
  {
    q: 'What if I’m not a student in Nigeria?',
    a: 'The 5-chapter template is tuned for Nigerian institutions, but IMRaD, dissertation, and blank templates work for any format.'
  }
];

function MockWorkspacePreview() {
  return (
    <div className="overflow-hidden rounded-2xl border border-sq-border bg-sq-surface shadow-2xl">
      <div className="flex items-center gap-2 border-b border-sq-border bg-sq-surface-2 px-4 py-3">
        <span className="h-3 w-3 rounded-full bg-sq-danger/70" />
        <span className="h-3 w-3 rounded-full bg-sq-warning/70" />
        <span className="h-3 w-3 rounded-full bg-sq-success/70" />
        <span className="ml-3 text-xs text-sq-text-muted">suduq.app/suduq-project/p/demo</span>
      </div>
      <div className="grid grid-cols-[140px_1fr_180px] gap-3 p-4 text-xs sm:grid-cols-[180px_1fr_220px]">
        <div className="space-y-2">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-sq-text-muted">Outline</p>
          {['Introduction', 'Literature Review', 'Methodology', 'Data Analysis', 'Conclusion'].map((title, index) => (
            <div
              key={title}
              className={`flex items-center gap-2 rounded-lg px-2 py-1.5 ${index === 1 ? 'bg-sq-accent/15 text-sq-accent' : 'text-sq-text-secondary'}`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${index < 2 ? 'bg-sq-success' : index === 2 ? 'bg-sq-warning' : 'bg-sq-text-muted'}`}
              />
              <span className="truncate">{title}</span>
            </div>
          ))}
        </div>
        <div className="space-y-2 rounded-xl border border-sq-border bg-sq-bg p-3">
          <p className="text-sm font-semibold text-sq-text">Chapter Two: Literature Review</p>
          <p className="text-sq-text-secondary leading-relaxed">
            Several studies have examined the relationship between social media use and academic performance
            <span className="mx-0.5 rounded bg-sq-accent/20 px-1 text-sq-accent">(Adeyemi, 2022)</span>. However,
            <span className="mx-0.5 rounded bg-sq-warning/20 px-1 text-sq-warning">most of these studies focus on
            secondary school students</span> rather than undergraduates...
          </p>
          <div className="rounded-lg border border-sq-warning/40 bg-sq-warning/10 px-2 py-1 text-[11px] text-sq-warning">
            Agent comment: this claim needs a citation specific to undergraduates.
          </div>
        </div>
        <div className="space-y-2 rounded-xl border border-sq-border bg-sq-bg p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-sq-text-muted">Agent</p>
          <div className="space-y-1.5">
            <div className="rounded-lg bg-sq-surface-2 px-2 py-1.5 text-sq-text-secondary">Find gaps in this chapter</div>
            <div className="rounded-lg bg-sq-accent/15 px-2 py-1.5 text-sq-accent">
              Found 2 claims without citations and 1 repeated point. Want me to draft suggestions?
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LandingPage() {
  const [plans, setPlans] = useState(null);

  useEffect(() => {
    const previousTitle = document.title;
    const metaDescriptionTag = document.querySelector('meta[name="description"]');
    const previousDescription = metaDescriptionTag?.getAttribute('content');

    document.title = 'Suduq Project Agent | AI thesis & project writing coach';
    metaDescriptionTag?.setAttribute(
      'content',
      'Plan, write, and defend your final-year project or thesis with an AI coach that never fabricates citations and never writes it for you.'
    );

    agentApi.get('/api/agent/billing/plans').then(setPlans).catch(() => setPlans(null));

    return () => {
      document.title = previousTitle;
      if (previousDescription) metaDescriptionTag?.setAttribute('content', previousDescription);
    };
  }, []);

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <div className="flex items-center gap-2 text-sq-text">
          <GraduationCap size={22} className="text-sq-accent" />
          <span className="font-semibold">Suduq Project Agent</span>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" size="sm">
            <Link to="/suduq-project/login">Log in</Link>
          </Button>
          <Button asChild size="sm">
            <Link to="/suduq-project/signup">
              Get started
              <ArrowRight size={14} />
            </Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-24 px-4 pb-24 sm:px-6">
        <section className="grid gap-10 pt-8 lg:grid-cols-2 lg:items-center lg:pt-16">
          <div className="space-y-6">
            <Badge variant="outline" className="gap-1.5">
              <Sparkles size={12} />
              Built for final-year students
            </Badge>
            <h1 className="font-sq-serif text-4xl leading-tight text-sq-text sm:text-5xl">
              Plan, write, and defend your project — with an honest AI coach.
            </h1>
            <p className="max-w-xl text-lg leading-relaxed text-sq-text-secondary">
              Suduq Project Agent helps you outline, write, check references, and prepare for your viva. It never
              invents a citation, never writes your conclusions for you, and every edit is a suggestion you approve.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link to="/suduq-project/signup">
                  Start your project free
                  <ArrowRight size={16} />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link to="/suduq-project/templates">See templates</Link>
              </Button>
            </div>
            <p className="text-xs text-sq-text-muted">No card required for the free plan. Cancel anytime.</p>
          </div>
          <MockWorkspacePreview />
        </section>

        <section className="space-y-8">
          <div className="max-w-2xl space-y-2">
            <h2 className="text-2xl font-semibold text-sq-text">Everything you need, nothing that writes it for you</h2>
            <p className="text-sq-text-secondary">A coach and editor across the whole lifecycle of your project.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <Card key={feature.title}>
                  <CardHeader>
                    <div className="mb-2 grid h-10 w-10 place-items-center rounded-xl bg-sq-accent/15 text-sq-accent">
                      <Icon size={18} />
                    </div>
                    <CardTitle className="text-base">{feature.title}</CardTitle>
                    <CardDescription>{feature.description}</CardDescription>
                  </CardHeader>
                </Card>
              );
            })}
          </div>
        </section>

        <section id="pricing" className="space-y-8">
          <div className="max-w-2xl space-y-2">
            <h2 className="text-2xl font-semibold text-sq-text">Simple, student-friendly pricing</h2>
            <p className="text-sq-text-secondary">Start free. Upgrade only when you need more.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {(plans?.plans || []).map((plan) => (
              <Card key={plan.key} className={plan.key === 'pro_monthly' ? 'border-sq-accent' : ''}>
                <CardHeader>
                  {plan.key === 'pro_monthly' ? <Badge className="w-fit">Most popular</Badge> : null}
                  <CardTitle>{plan.label}</CardTitle>
                  <p className="pt-1 text-3xl font-semibold text-sq-text">
                    {plan.priceNgn ? `₦${plan.priceNgn.toLocaleString()}` : 'Free'}
                    {plan.billingPeriod === 'monthly' ? <span className="text-sm text-sq-text-muted">/month</span> : null}
                  </p>
                </CardHeader>
                <CardContent className="space-y-3">
                  <ul className="space-y-2 text-sm text-sq-text-secondary">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2">
                        <Check size={14} className="mt-0.5 shrink-0 text-sq-success" />
                        {feature}
                      </li>
                    ))}
                  </ul>
                  <Button asChild className="w-full" variant={plan.key === 'pro_monthly' ? 'default' : 'outline'}>
                    <Link to="/suduq-project/signup">{plan.priceNgn ? 'Choose plan' : 'Start free'}</Link>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        <section className="space-y-8">
          <h2 className="text-2xl font-semibold text-sq-text">Frequently asked questions</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {FAQ.map((item) => (
              <div key={item.q} className="rounded-xl border border-sq-border p-4">
                <p className="font-medium text-sq-text">{item.q}</p>
                <p className="mt-1 text-sm text-sq-text-secondary">{item.a}</p>
              </div>
            ))}
          </div>
        </section>

        <section>
          <Card className="border-sq-accent/40 bg-sq-accent/5">
            <CardContent className="space-y-3 p-6">
              <div className="flex items-center gap-2 text-sq-accent">
                <ShieldCheck size={18} />
                <p className="font-semibold">Academic integrity statement</p>
              </div>
              <p className="text-sm leading-relaxed text-sq-text-secondary">
                Suduq Project Agent is built to support your learning, not replace it. It will not write your project
                from nothing, fabricate citations, data, or results, or claim to help you evade AI-detection tools.
                Every suggested edit must be reviewed and approved by you, and an AI-use disclosure log is available
                for your supervisor at any time. Always follow your institution&rsquo;s policy on AI use in academic
                work.
              </p>
            </CardContent>
          </Card>
        </section>
      </main>

      <footer className="border-t border-sq-border px-4 py-8 text-center text-xs text-sq-text-muted sm:px-6">
        Suduq Project Agent — part of{' '}
        <Link to="/" className="underline-offset-2 hover:underline">
          Suduq
        </Link>
        , built by Qudus.
      </footer>
    </div>
  );
}
