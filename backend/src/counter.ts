import { Router } from 'express'
import { z } from 'zod'
import { HttpError } from './errors.ts'
import type { Storage } from './storage/types.ts'

const KEY = 'usage/totals.json'
const names = ['visitors', 'cooks', 'photos', 'recipes'] as const
const bodySchema = z.object({ name: z.enum(names) })
type Totals = Record<(typeof names)[number], number>

// totals only, nothing about who was counted
// shortcut: anyone can send fake counts, add a check if the numbers ever look wrong
export function counterRouter(storage: Storage): Router {
  const router = Router()
  let queue: Promise<unknown> = Promise.resolve()

  const read = async (): Promise<Totals> => {
    const saved = await storage.get(KEY)
    const empty = { visitors: 0, cooks: 0, photos: 0, recipes: 0 }
    return saved ? { ...empty, ...JSON.parse(saved.toString()) } : empty
  }

  router.get('/', async (_req, res) => {
    res.json(await read())
  })

  router.post('/', async (req, res) => {
    const body = bodySchema.safeParse(req.body)
    if (!body.success) throw new HttpError(400, 'invalid_count', 'Unknown counter.')
    // one at a time, so no count gets lost
    const run = queue.then(async () => {
      const totals = await read()
      totals[body.data.name]++
      await storage.put(KEY, Buffer.from(JSON.stringify(totals)), 'application/json')
    })
    queue = run.catch(() => {})
    await run
    res.status(204).end()
  })

  return router
}
