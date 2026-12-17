import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { agentApi } from '../lib/api';

export default function TemplatesPage() {
  const [templates, setTemplates] = useState(null);

  useEffect(() => {
    agentApi
      .get('/api/agent/projects/templates')
      .then((data) => setTemplates(data.templates))
      .catch(() => setTemplates([]));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-sq-text">Templates</h1>
        <p className="text-sm text-sq-text-secondary">Every template seeds your outline with short guidance per section.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(templates || []).map((template) => (
          <Card key={template.key}>
            <CardHeader>
              <CardTitle className="text-base">{template.label}</CardTitle>
              <CardDescription>{template.description}</CardDescription>
            </CardHeader>
            <CardContent>
              <Badge variant="muted">{template.chapterCount} chapters</Badge>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
