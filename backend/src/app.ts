import { join } from 'node:path'
import express from 'express'
import { rateLimit } from 'express-rate-limit'
import type { Kitchen } from './ai/kitchen.ts'
import type { Config } from './config.ts'
import type { Samples } from './demo/samples.ts'
import { errorHandler, HttpError, notFound } from './errors.ts'
import { photosRouter } from './photos.ts'
import { recipesRouter } from './recipes.ts'
import { LocalStorage } from './storage/local.ts'
import type { Storage } from './storage/types.ts'

export interface AppDeps {
  config: Config
  storage: Storage
  // null in demo mode
  kitchen: Kitchen | null
  samples: Samples
}

export function createApp({ config, storage, kitchen, samples }: AppDeps) {
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', config.TRUST_PROXY_HOPS)

  app.get('/api/health', (req, res) => {
    // temporary, to count the proxies in front of the server
    const forwarded = req.get('x-forwarded-for')
    res.json({ status: 'ok', mode: kitchen ? 'live' : 'demo', forwarded })
  })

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
  )
  app.use(express.json({ limit: '20kb' }))

  app.use('/api/photos', photosRouter(storage, kitchen, samples))
  app.get('/api/samples', async (_req, res) => {
    res.json({ samples: await samples.list(storage) })
  })
  app.use('/api/recipes', recipesRouter(kitchen))

  if (storage instanceof LocalStorage) {
    for (const folder of ['photos', 'samples']) {
      app.use(
        `/files/${folder}`,
        express.static(join(storage.root, folder), { immutable: true, maxAge: '1y', index: false }),
      )
    }
  }

  if (config.STATIC_DIR) app.use(express.static(config.STATIC_DIR))

  app.use(notFound)
  app.use(errorHandler)
  return app
}
