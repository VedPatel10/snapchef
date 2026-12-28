import { z } from 'zod'

export const ingredientName = z.string().trim().toLowerCase().min(1).max(60)

// "looks" comes first so the AI describes an item before it names it
export const foundSchema = z.object({
  items: z
    .array(
      z.object({
        looks: z.string().max(200),
        foods: z.array(ingredientName).max(4),
        kind: z.enum(['main', 'extra']),
      }),
    )
    .max(40),
})

export interface Found {
  // main foods first, then extras
  ingredients: string[]
  extras: string[]
  // foods the AI could not tell apart, for the cook to answer
  questions: { looks: string; options: string[] }[]
}

export const recipeSchema = z.object({
  title: z.string().min(1).max(120),
  description: z.string().max(400),
  minutes: z.number().int().min(1).max(600),
  uses: z.array(z.string().max(120)).describe('Ingredients the cook already has'),
  missing: z.array(z.string().max(120)).describe('Extra ingredients the cook needs to buy'),
  steps: z.array(z.string().min(1).max(600)).min(1).max(20),
})

export const recipesSchema = z.object({ recipes: z.array(recipeSchema).min(1).max(5) })

export type Recipe = z.infer<typeof recipeSchema>

export interface Chef {
  // part of the cache key
  readonly id: string
  // overrides the kitchen's daily limit
  readonly dailyLimit?: number | undefined
  findIngredients(photo: Buffer): Promise<Found>
  suggestRecipes(ingredients: string[]): Promise<Recipe[]>
}
