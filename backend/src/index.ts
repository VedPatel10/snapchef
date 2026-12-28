import { fileURLToPath } from 'node:url'
import { Kitchen } from './ai/kitchen.ts'
import { OpenAiChef } from './ai/openai.ts'
import { createApp } from './app.ts'
import { loadConfig, type Config } from './config.ts'
import { Samples } from './demo/samples.ts'
import { createStorage } from './storage/index.ts'
import { LocalStorage } from './storage/local.ts'
import type { Storage } from './storage/types.ts'

const DAY_MS = 24 * 60 * 60 * 1000

function createKitchen(config: Config, storage: Storage): Kitchen | null {
  if (!config.AI_API_KEY) return null
  if (!config.AI_MODEL) throw new Error('Set AI_MODEL as well as AI_API_KEY')
  const chef = new OpenAiChef({
    apiKey: config.AI_API_KEY,
    model: config.AI_MODEL,
    baseURL: config.AI_BASE_URL,
    reasoning: config.AI_REASONING,
  })
  return new Kitchen({
    chef,
    storage,
    dailyLimit: config.AI_DAILY_LIMIT,
    visitorLimit: config.AI_VISITOR_LIMIT,
  })
}

const config = loadConfig()
const storage = createStorage(config)
if (storage instanceof LocalStorage) {
  const cleanUp = () => storage.deleteOlderThan('photos', DAY_MS)
  await cleanUp()
  setInterval(() => cleanUp().catch(console.error), DAY_MS / 24).unref()
}
const kitchen = createKitchen(config, storage)
const samples = await Samples.load(fileURLToPath(new URL('../samples', import.meta.url)), storage)

const server = createApp({ config, storage, kitchen, samples }).listen(config.PORT, (err) => {
  if (err) throw err
  console.log(
    `SnapChef API listening on http://localhost:${config.PORT} (${kitchen ? 'live' : 'demo'} mode)`,
  )
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => server.close())
}
