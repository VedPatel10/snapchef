import { join } from 'node:path';
import cors from 'cors';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import type { Kitchen } from './ai/kitchen.ts';
import type { Config } from './config.ts';
import type { Samples } from './demo/samples.ts';
import { errorHandler, HttpError, notFound } from './errors.ts';
import { photosRouter } from './photos.ts';
import { recipesRouter } from './recipes.ts';
import { LocalStorage } from './storage/local.ts';
import type { Storage } from './storage/types.ts';

export interface AppDeps {
  config: Config;
  storage: Storage;
  /** Null when there is no AI key. The app then runs in demo mode. */
  kitchen: Kitchen | null;
  samples: Samples;
}

export function createApp({ config, storage, kitchen, samples }: AppDeps) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.TRUST_PROXY_HOPS);
  app.use(cors({ origin: config.CORS_ORIGIN }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', mode: kitchen ? 'live' : 'demo' });
  });

  app.use(
    '/api',
    rateLimit({
      windowMs: 60_000,
      limit: config.RATE_LIMIT_PER_MINUTE,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      handler: (_req, _res, next) =>
        next(new HttpError(429, 'rate_limited', 'Too many requests. Wait a minute and try again.')),
    }),
  );
  app.use(express.json({ limit: '20kb' }));

  app.use('/api/photos', photosRouter(storage, kitchen, samples));
  app.get('/api/samples', async (_req, res) => {
    res.json({ samples: await samples.list(storage) });
  });
  app.use('/api/recipes', recipesRouter(kitchen));

  if (storage instanceof LocalStorage) {
    app.use('/files/photos', express.static(join(storage.root, 'photos'), { immutable: true, maxAge: '1y', index: false }));
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
