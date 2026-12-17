import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import healthRoutes from './routes/health.js';
import imageRoutes from './routes/images.js';
import videoRoutes from './routes/video.js';
import paraphraseRoutes from './routes/paraphrase.js';
import agentAuthRoutes from './routes/agentAuth.js';
import projectsRoutes from './routes/projects.js';
import chaptersRoutes from './routes/chapters.js';
import referencesRoutes from './routes/references.js';
import tasksRoutes from './routes/tasks.js';
import agentChatRoutes from './routes/agentChat.js';
import billingRoutes, { paystackWebhookHandler } from './routes/billing.js';
import adminRoutes from './routes/admin.js';
import sourcesRoutes from './routes/sources.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';

const app = express();

app.set('trust proxy', 1);
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' }
  })
);

function stripTrailingSlash(value) {
  return value.replace(/\/+$/, '');
}

function parseCorsOrigins() {
  return (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((value) => stripTrailingSlash(value.trim()))
    .filter(Boolean);
}

function toOriginMatcher(origin) {
  if (!origin.includes('*')) {
    return origin;
  }

  const escaped = origin.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`^${escaped}$`);
}

function resolveCorsOptions() {
  const configuredOrigins = parseCorsOrigins();

  if (!configuredOrigins.length) {
    if (process.env.NODE_ENV === 'production') {
      console.warn('CORS_ORIGINS is not set; rejecting cross-origin requests in production.');
      return { origin: false };
    }

    return { origin: true, credentials: true };
  }

  const matchers = configuredOrigins.map(toOriginMatcher);

  return {
    credentials: true,
    origin(origin, callback) {
      if (!origin) {
        return callback(null, true);
      }

      const normalized = stripTrailingSlash(origin);
      const allowed = matchers.some((matcher) =>
        matcher instanceof RegExp ? matcher.test(normalized) : matcher === normalized
      );

      if (!allowed) {
        console.warn(`CORS blocked request from origin: ${origin}`);
      }

      return callback(null, allowed);
    }
  };
}

app.use(cors(resolveCorsOptions()));
app.use(cookieParser());

// Paystack's webhook signature is computed over the raw request bytes, so this
// route must see the unparsed body — register it before the global express.json().
app.post('/api/agent/billing/webhook', express.raw({ type: 'application/json' }), paystackWebhookHandler);

app.use(express.json({ limit: '2mb' }));

app.use('/api/health', healthRoutes);
app.use('/api/images', imageRoutes);
app.use('/api/video', videoRoutes);
app.use('/api/paraphrase', paraphraseRoutes);

app.use('/api/agent/auth', agentAuthRoutes);
app.use('/api/agent/billing', billingRoutes);
app.use('/api/agent/projects/:projectId/chapters', chaptersRoutes);
app.use('/api/agent/projects/:projectId/references', referencesRoutes);
app.use('/api/agent/projects/:projectId/tasks', tasksRoutes);
app.use('/api/agent/projects/:projectId/sources', sourcesRoutes);
app.use('/api/agent/projects/:projectId/agent', agentChatRoutes);
app.use('/api/agent/projects', projectsRoutes);
app.use('/api/agent/admin', adminRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
