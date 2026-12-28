import { Router } from 'express'
import { ipKeyGenerator } from 'express-rate-limit'
import { z } from 'zod'
import type { Kitchen } from './ai/kitchen.ts'
import { ingredientName } from './ai/types.ts'
import { fromCookbook } from './demo/cookbook.ts'
import { HttpError } from './errors.ts'
import { useFirst } from './shelf-life.ts'

const bodySchema = z.object({ ingredients: z.array(ingredientName).min(1).max(40) })

export function recipesRouter(kitchen: Kitchen | null): Router {
  const router = Router()
  router.post('/', async (req, res) => {
    const body = bodySchema.safeParse(req.body)
    if (!body.success) {
      throw new HttpError(
        400,
        'invalid_ingredients',
        'Send between 1 and 40 ingredient names, up to 60 characters each.',
      )
    }
    const { ingredients } = body.data
    const first = useFirst(ingredients)
    const saved = () =>
      res.json({ recipes: fromCookbook(ingredients), useFirst: first, source: 'saved' })
    if (!kitchen) return void saved()
    try {
      res.json({
        recipes: await kitchen.suggestRecipes(ingredients, ipKeyGenerator(req.ip ?? '')),
        useFirst: first,
        source: 'ai',
      })
    } catch (err) {
      // fall back to saved recipes
      if (err instanceof HttpError) return void saved()
      throw err
    }
  })
  return router
}
