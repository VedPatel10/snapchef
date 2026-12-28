// scores the photo step against bench/fridges.json, three Cloudflare requests per photo
// node --env-file=backend/.env bench/accuracy.ts tune
import { readFile } from 'node:fs/promises'
import { OpenAiChef } from '../backend/src/ai/openai.ts'
import { sameIngredient } from '../backend/src/names.ts'

interface Fridge {
  id: string
  set: string
  // clearly visible, "a|b" means either name is right
  must: string[]
  // possible but unclear, so never counted as wrong
  maybe: string[]
}

const set = process.argv[2] ?? 'tune'
const all: Fridge[] = JSON.parse(await readFile(new URL('fridges.json', import.meta.url), 'utf8'))
const fridges = all.filter((f) => f.set === set)
const chef = new OpenAiChef({
  apiKey: process.env.CLOUDFLARE_API_TOKEN!,
  model: '@cf/google/gemma-4-26b-a4b-it',
  baseURL: `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/ai/v1`,
  extra: { chat_template_kwargs: { enable_thinking: false } },
  closeUps: true,
  timeoutMs: 20_000,
})

const matches = (label: string, food: string) =>
  label.split('|').some((name) => sameIngredient(name, food))
const total = { must: 0, listed: 0, asked: 0, madeUp: 0, failed: 0 }

await Promise.all(
  fridges.map(async ({ id, must, maybe }) => {
    const start = Date.now()
    const photo = await readFile(new URL(`fridges/${id}.jpg`, import.meta.url))
    const found = await chef.findIngredients(photo).catch(() => null)
    const seconds = ((Date.now() - start) / 1000).toFixed(1)
    total.must += must.length
    if (!found) {
      total.failed++
      return console.log(`${id} ${seconds}s failed`)
    }
    const { ingredients, extras, questions } = found
    const listed = must.filter((m) => ingredients.some((i) => matches(m, i)))
    const asked = must.filter(
      (m) => !listed.includes(m) && questions.some((q) => q.options.some((o) => matches(m, o))),
    )
    const madeUp = ingredients.filter(
      (i) => !extras.includes(i) && ![...must, ...maybe].some((m) => matches(m, i)),
    )
    total.listed += listed.length
    total.asked += asked.length
    total.madeUp += madeUp.length
    const missed = must.filter((m) => !listed.includes(m) && !asked.includes(m))
    console.log(
      `${id} ${seconds}s found ${listed.length + asked.length}/${must.length}, missed [${missed.join(', ')}], made up [${madeUp.join(', ')}], asked ${questions.length}`,
    )
    if (process.env.VERBOSE) console.log('  ', JSON.stringify(found))
  }),
)
console.log(JSON.stringify({ set, photos: fridges.length, ...total }))
