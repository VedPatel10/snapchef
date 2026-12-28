import { z } from 'zod';

export const ingredientName = z.string().trim().toLowerCase().min(1).max(60);

export const ingredientsSchema = z.object({
  ingredients: z.array(ingredientName).max(40),
});

export const recipeSchema = z.object({
  title: z.string().min(1).max(120),
  description: z.string().max(400),
  minutes: z.number().int().min(1).max(600),
  uses: z.array(z.string().max(120)).describe('Ingredients the cook already has'),
  missing: z.array(z.string().max(120)).describe('Extra ingredients the cook needs to buy'),
  steps: z.array(z.string().min(1).max(600)).min(1).max(20),
});

export const recipesSchema = z.object({ recipes: z.array(recipeSchema).min(1).max(5) });

export type Recipe = z.infer<typeof recipeSchema>;

export interface Chef {
  /** Identifies the model and prompt version, so changing either one starts a fresh cache. */
  readonly id: string;
  findIngredients(photo: Buffer): Promise<string[]>;
  suggestRecipes(ingredients: string[]): Promise<Recipe[]>;
}
