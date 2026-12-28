import { fileURLToPath } from 'node:url'
import { Kitchen } from './ai/kitchen.ts'
import { OpenAiChef } from './ai/openai.ts'
import type { Chef } from './ai/types.ts'
import { createApp } from './app.ts'
import { loadConfig, type Config } from './config.ts'
import { Samples } from './demo/samples.ts'
import { createStorage } from './storage/index.ts'
import { LocalStorage } from './storage/local.ts'
import type { Storage } from './storage/types.ts'

const DAY_MS = 24 * 60 * 60 * 1000

function createKitchen(config: Config, storage: Storage): Kitchen | null {
  const chefs: Chef[] = []
  if (config.CLOUDFLARE_API_TOKEN) {
    if (!config.CLOUDFLARE_ACCOUNT_ID) {
      throw new Error('Set CLOUDFLARE_ACCOUNT_ID as well as CLOUDFLARE_API_TOKEN')
    }
    const cloudflare = new OpenAiChef({
      apiKey: config.CLOUDFLARE_API_TOKEN,
      model: '@cf/google/gemma-4-26b-a4b-it',
      baseURL: `https://api.cloudflare.com/client/v4/accounts/${config.CLOUDFLARE_ACCOUNT_ID}/ai/v1`,
      // thinking made recipes take over 45 seconds
      extra: { chat_template_kwargs: { enable_thinking: false } },
      closeUps: true,
      // answers take 2 to 12 seconds, or never come
      timeoutMs: 20_000,
      dailyLimit: config.CLOUDFLARE_DAILY_LIMIT,
    })
    // listed twice, because a second try usually works
    chefs.push(cloudflare, cloudflare)
  }
  if (config.AI_API_KEY) {
    if (!config.AI_MODEL) throw new Error('Set AI_MODEL as well as AI_API_KEY')
    chefs.push(
      new OpenAiChef({
        apiKey: config.AI_API_KEY,
        model: config.AI_MODEL,
        baseURL: config.AI_BASE_URL,
        reasoning: config.AI_REASONING,
      }),
    )
  }
  if (!chefs.length) return null
  return new Kitchen({
    chefs,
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
