import { Router } from 'express';
import { z } from 'zod';
import type { Kitchen } from './ai/kitchen.ts';
import { ingredientName } from './ai/types.ts';
import { fromCookbook } from './demo/cookbook.ts';
import { HttpError } from './errors.ts';

const bodySchema = z.object({ ingredients: z.array(ingredientName).min(1).max(40) });

export function recipesRouter(kitchen: Kitchen | null): Router {
  const router = Router();
  router.post('/', async (req, res) => {
    const body = bodySchema.safeParse(req.body);
    if (!body.success) {
      throw new HttpError(400, 'invalid_ingredients', 'Send between 1 and 40 ingredient names, up to 60 characters each.');
    }
    const { ingredients } = body.data;
    const saved = () => res.json({ recipes: fromCookbook(ingredients), source: 'saved' });
    if (!kitchen) return void saved();
    try {
      res.json({ recipes: await kitchen.suggestRecipes(ingredients), source: 'ai' });
    } catch (err) {
      // Out of free AI calls: saved recipes are more useful than an error, and are labelled as saved.
      if (err instanceof HttpError && err.code === 'daily_limit') return void saved();
      throw err;
    }
  });
  return router;
}
