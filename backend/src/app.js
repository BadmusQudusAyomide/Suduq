import express from 'express';
import cors from 'cors';
import healthRoutes from './routes/health.js';
import imageRoutes from './routes/images.js';
import videoRoutes from './routes/video.js';
import paraphraseRoutes from './routes/paraphrase.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';

const app = express();

app.set('trust proxy', 1);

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

    return { origin: true };
  }

  const matchers = configuredOrigins.map(toOriginMatcher);

  return {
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
app.use(express.json({ limit: '2mb' }));


app.use('/api/health', healthRoutes);
app.use('/api/images', imageRoutes);
app.use('/api/video', videoRoutes);
app.use('/api/paraphrase', paraphraseRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
