import { fileURLToPath } from 'node:url'
import { Kitchen } from './ai/kitchen.ts'
import { OpenAiChef } from './ai/openai.ts'
import { createApp } from './app.ts'
import { loadConfig, type Config } from './config.ts'
import { Samples } from './demo/samples.ts'
import { createStorage } from './storage/index.ts'
import type { Storage } from './storage/types.ts'

function createKitchen(config: Config, storage: Storage): Kitchen | null {
  if (!config.AI_API_KEY) return null
  if (!config.AI_MODEL) throw new Error('Set AI_MODEL as well as AI_API_KEY')
  const chef = new OpenAiChef({
    apiKey: config.AI_API_KEY,
    model: config.AI_MODEL,
    baseURL: config.AI_BASE_URL,
    reasoning: config.AI_REASONING,
  })
  return new Kitchen({ chef, storage, dailyLimit: config.AI_DAILY_LIMIT })
}

const config = loadConfig()
const storage = createStorage(config)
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
