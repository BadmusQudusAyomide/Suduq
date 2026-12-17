import { Link } from 'react-router-dom';
import { ArrowRight, Coffee, GraduationCap, Search, Sparkles, UserRound } from 'lucide-react';
import { categories, getToolsByCategory, getFeaturedTools } from '../lib/tool-registry';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';

const BUY_ME_A_COFFEE_URL = 'https://buymeacoffee.com/badmusqudut';

const categoryPaths = {
  images: '/tools/images',
  text: '/tools/text',
  video: '/tools/video',
  creators: '/tools/creators',
  dev: '/tools/dev',
  utility: '/tools/utility'
};

export default function Dashboard() {
  const featuredTools = getFeaturedTools();

  return (
    <div className="grid gap-4">
      <Card className="overflow-hidden border-none bg-[#0e1116] text-white">
        <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white/10">
              <GraduationCap size={22} />
            </div>
            <div className="space-y-1.5">
              <Badge className="w-fit gap-1 bg-white/15 text-white">
                <Sparkles size={12} />
                New product
              </Badge>
              <CardTitle className="text-xl text-white">Suduq Project Agent</CardTitle>
              <CardDescription className="max-w-xl text-white/70">
                Plan, write, and defend your final-year project or thesis with an AI coach that never fabricates
                citations and never writes it for you. Its own dark workspace, separate from the tools above.
              </CardDescription>
            </div>
          </div>
          <Button asChild className="shrink-0 bg-white text-[#0e1116] hover:bg-white/90">
            <Link to="/suduq-project">
              Open Project Agent
              <ArrowRight size={16} />
            </Link>
          </Button>
        </CardContent>
      </Card>

      {featuredTools.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {featuredTools.map((tool) => (
            <Card key={tool.path} className="overflow-hidden border-primary/30 bg-gradient-to-br from-primary/5 via-background to-background">
              <CardHeader>
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-2">
                    <Badge className="w-fit gap-1">
                      <Sparkles size={12} />
                      Featured tool
                    </Badge>
                    <CardTitle className="text-xl">{tool.label}</CardTitle>
                    <CardDescription>{tool.description}</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <Button asChild>
                  <Link to={tool.path}>
                    Try it now
                    <ArrowRight size={16} />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}

      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-background via-background to-muted/30">
          <CardHeader className="space-y-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="space-y-2">
                <Badge className="w-fit">Suduq by Qudus</Badge>
                <CardTitle className="text-3xl">One glance, three workspaces.</CardTitle>
                <CardDescription className="max-w-2xl text-base">
                  Start with a category, then open the exact tool you need from its dedicated page.
                </CardDescription>
              </div>

              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Search size={16} />
                Category-first navigation
              </div>
            </div>
          </CardHeader>
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-3">
        {categories
          .filter((category) => categoryPaths[category.key])
          .map((category) => {
            const Icon = category.icon;
            const toolCount = getToolsByCategory(category.key).length;

            return (
              <Card key={category.key} className="h-full">
                <CardHeader>
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-3">
                      <div className="grid h-12 w-12 place-items-center rounded-xl border bg-muted">
                        <Icon size={18} />
                      </div>
                      <div>
                        <CardTitle className="text-xl">{category.label}</CardTitle>
                        <CardDescription className="mt-1">{category.description}</CardDescription>
                      </div>
                    </div>
                    <Badge variant="secondary">{toolCount} tools</Badge>
                  </div>
                </CardHeader>
                <CardContent className="flex items-center justify-between gap-3">
                  <p className="text-sm text-muted-foreground">Open the full list for this workspace.</p>
                  <Button asChild variant="outline" size="sm">
                    <Link to={categoryPaths[category.key]}>
                      Open
                      <ArrowRight size={16} />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            );
          })}
      </div>

      <Card className="border-primary/30 bg-primary/5">
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border bg-background">
              <UserRound size={18} />
            </div>
            <div>
              <p className="text-sm font-medium text-foreground">Built by Badmus Qudus Ayomide</p>
              <p className="text-sm text-muted-foreground">
                A full-stack developer in Nigeria. If Suduq saved you time, say hello or buy a coffee.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/about">
                <UserRound size={14} />
                About the developer
              </Link>
            </Button>
            <Button asChild size="sm" className="gap-1.5 bg-[#FFDD00] text-black hover:bg-[#FFDD00]/90">
              <a href={BUY_ME_A_COFFEE_URL} target="_blank" rel="noreferrer">
                <Coffee size={14} />
                Buy me a coffee
              </a>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
