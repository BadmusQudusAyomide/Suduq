import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Coffee, ExternalLink, Github, Globe, Linkedin, Mail, Sparkles, Twitter } from 'lucide-react';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';

const BUY_ME_A_COFFEE_URL = 'https://buymeacoffee.com/badmusqudut';

const socials = [
  { label: 'Portfolio', href: 'https://badmusqudusayomide.vercel.app/', icon: Globe },
  { label: 'GitHub', href: 'https://github.com/BadmusQudusAyomide', icon: Github },
  { label: 'LinkedIn', href: 'https://ng.linkedin.com/in/qudus-ayomide-badmus', icon: Linkedin },
  { label: 'X / Twitter', href: 'https://x.com/Codestreamyy', icon: Twitter },
  { label: 'Email', href: 'mailto:badmusqududayomide@gmail.com', icon: Mail }
];

const skills = [
  { name: 'JavaScript', years: '5 yrs' },
  { name: 'React', years: '4 yrs' },
  { name: 'CSS / Sass', years: '5 yrs' },
  { name: 'TypeScript', years: '3 yrs' },
  { name: 'Node.js', years: '3 yrs' },
  { name: 'Figma', years: '4 yrs' },
  { name: 'Next.js', years: '2 yrs' },
  { name: 'Tailwind CSS', years: '2 yrs' },
  { name: 'MongoDB', years: '2 yrs' },
  { name: 'Three.js', years: '1 yr' }
];

const projects = [
  {
    name: 'Suduq',
    description: 'This toolkit — a fast, browser-first utility suite for image, text, dev, and everyday tools.',
    stack: 'React, Vite, Tailwind, Express, Sharp'
  },
  {
    name: 'Blorbmart (Buyer + Seller Dashboard)',
    description: 'An e-commerce platform with product discovery, checkout, and a seller portal for inventory and order analytics.',
    stack: 'React, TypeScript, Firebase'
  },
  {
    name: 'Social Media Mesh',
    description: 'A full-stack social platform with authentication, posts, likes, comments, and profiles.',
    stack: 'Node.js, Express, MongoDB'
  },
  {
    name: 'Smart GPA Calculator',
    description: 'A mobile app that helps students calculate and optimize their GPA.',
    stack: 'Flutter'
  },
  {
    name: 'Student Attendance System',
    description: 'A geolocation and face-recognition based attendance tracker.',
    stack: 'React, Node.js'
  }
];

export default function AboutPage() {
  useEffect(() => {
    const metaDescriptionTag = document.querySelector('meta[name="description"]');
    const previousTitle = document.title;
    const previousDescription = metaDescriptionTag?.getAttribute('content');

    document.title = 'About the developer | Suduq';
    metaDescriptionTag?.setAttribute(
      'content',
      'Meet Badmus Qudus Ayomide, the full-stack developer behind Suduq — a fast browser utility suite for image, text, dev, and everyday tools.'
    );

    return () => {
      document.title = previousTitle;
      if (previousDescription) {
        metaDescriptionTag?.setAttribute('content', previousDescription);
      }
    };
  }, []);

  return (
    <div className="grid gap-4">
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-primary/10 via-background to-background">
          <CardHeader className="space-y-4">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-3">
                <Badge className="w-fit gap-1">
                  <Sparkles size={12} />
                  Built by Qudus
                </Badge>
                <CardTitle className="text-3xl sm:text-4xl">Badmus Qudus Ayomide</CardTitle>
                <CardDescription className="max-w-2xl text-base">
                  Transforming vision into impactful digital reality. A full-stack developer based in Nigeria,
                  focused on building fast, accessible, and beautiful web experiences — React, Next.js, and
                  Node.js are home turf.
                </CardDescription>
                <div className="flex flex-wrap gap-3 pt-2 text-sm text-muted-foreground">
                  <span>5+ years learning &amp; building</span>
                  <span aria-hidden="true">&middot;</span>
                  <span>50+ projects shipped</span>
                </div>
              </div>

              <div className="flex shrink-0 flex-col flex-wrap gap-2 sm:flex-row lg:flex-col">
                <Button asChild size="lg" className="gap-2 bg-[#FFDD00] text-black hover:bg-[#FFDD00]/90">
                  <a href={BUY_ME_A_COFFEE_URL} target="_blank" rel="noreferrer">
                    <Coffee size={18} />
                    Buy me a coffee
                  </a>
                </Button>
                <Button asChild variant="outline">
                  <a href="https://badmusqudusayomide.vercel.app/" target="_blank" rel="noreferrer">
                    View full portfolio
                    <ExternalLink size={14} />
                  </a>
                </Button>
              </div>
            </div>
          </CardHeader>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Notable projects</CardTitle>
            <CardDescription>A few things Qudus has built, including this one.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {projects.map((project) => (
              <div key={project.name} className="rounded-lg border bg-muted/20 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium text-foreground">{project.name}</p>
                  <Badge variant="outline">{project.stack}</Badge>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{project.description}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        <div className="grid gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Skills</CardTitle>
              <CardDescription>Tools Qudus reaches for most.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {skills.map((skill) => (
                <Badge key={skill.name} variant="secondary">
                  {skill.name} &middot; {skill.years}
                </Badge>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Find Qudus online</CardTitle>
              <CardDescription>Say hello, hire, or follow along.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {socials.map((social) => {
                const Icon = social.icon;
                return (
                  <a
                    key={social.label}
                    href={social.href}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-3 rounded-md border px-3 py-2 text-sm transition-colors hover:bg-accent hover:text-accent-foreground"
                  >
                    <Icon size={16} />
                    {social.label}
                  </a>
                );
              })}
            </CardContent>
          </Card>

          <Card className="border-primary/30 bg-primary/5">
            <CardContent className="space-y-3 p-5">
              <p className="text-sm text-muted-foreground">
                Suduq is free to use. If it saved you time, a coffee goes a long way.
              </p>
              <Button asChild className="w-full gap-2 bg-[#FFDD00] text-black hover:bg-[#FFDD00]/90">
                <a href={BUY_ME_A_COFFEE_URL} target="_blank" rel="noreferrer">
                  <Coffee size={16} />
                  buymeacoffee.com/badmusqudut
                </a>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <p className="text-center text-xs text-muted-foreground">
        <Link to="/" className="underline-offset-2 hover:underline">
          Back to the Suduq dashboard
        </Link>
      </p>
    </div>
  );
}
