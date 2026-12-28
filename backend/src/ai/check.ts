import { COOKBOOK } from '../demo/cookbook.ts'
import { sameIngredient, sameName, words } from '../names.ts'
import type { Recipe } from './types.ts'

const PANTRY = ['oil', 'olive oil', 'vegetable oil', 'sesame oil', 'salt', 'pepper', 'black pepper']
const FILLER = /pantry|staple|^(none|nothing|n\/a|water)$/i

// shortcut: only finds the foods listed here, add more when a recipe slips through
const FOODS = [
  ...PANTRY,
  ...COOKBOOK.flatMap((r) => r.ingredients),
  ...['chicken', 'turkey', 'beef', 'pork', 'lamb', 'bacon', 'sausage', 'tuna', 'shrimp', 'tofu'],
  ...['milk', 'coconut milk', 'cream', 'cream cheese', 'yogurt', 'cheddar', 'parmesan', 'feta'],
  ...['mozzarella', 'flour', 'sugar', 'honey', 'mustard', 'ketchup', 'mayonnaise', 'vinegar'],
  ...['rice vinegar', 'stock', 'broth', 'tomato paste', 'fish sauce', 'peanut butter', 'tortilla'],
  ...[
    'zucchini',
    'eggplant',
    'cauliflower',
    'kale',
    'spinach',
    'lettuce',
    'ginger',
    'sweet potato',
  ],
  ...['corn', 'pea', 'chickpea', 'lentil', 'garlic powder', 'onion powder', 'paprika', 'oregano'],
  ...['thyme', 'rosemary', 'parsley', 'cilantro', 'chili flake', 'lime', 'apple', 'banana'],
]
  .map((food) => words(food).join(' '))
  // longest first, so "coconut milk" is not read as "milk"
  .sort((a, b) => b.length - a.length)

function foodsIn(text: string): string[] {
  let rest = ` ${words(text).join(' ')} `
  return FOODS.filter((food) => {
    const found = rest.includes(` ${food} `)
    if (found) rest = rest.replaceAll(` ${food} `, ' . ')
    return found
  })
}

// makes the ticket match the steps, so nobody finds out halfway that something is missing
export function checkRecipe(recipe: Recipe, have: string[]): Recipe {
  const isPantry = (item: string) => PANTRY.some((p) => sameName(p, item))
  const uses = recipe.uses.filter((i) => isPantry(i) || have.some((h) => sameIngredient(h, i)))
  const missing: string[] = []

  const add = (item: string) => {
    if (isPantry(item) || FILLER.test(item)) return
    const owned = have.find((h) => sameName(h, item))
    const list = owned ? uses : missing
    if (!list.some((i) => sameName(i, item))) list.push(owned ?? item)
  }
  recipe.uses.filter((i) => !uses.includes(i)).forEach(add)
  recipe.missing.forEach(add)

  // "red onion" on the ticket covers "onion" in a step, "coconut" does not cover "coconut milk"
  const covers = (item: string, food: string) =>
    food.split(' ').every((w) => words(item).includes(w))
  for (const food of foodsIn(recipe.steps.join(' . '))) {
    if ([...uses, ...missing].some((i) => covers(i, food))) continue
    add(have.find((h) => covers(h, food)) ?? food)
  }
  // the total can not be shorter than the steps
  const inSteps = [...recipe.steps.join(' ').matchAll(/(\d+) min/g)].map(([, n]) => Number(n))
  const minutes = Math.max(
    recipe.minutes,
    inSteps.reduce((sum, n) => sum + n, 0),
  )
  return { ...recipe, minutes, uses, missing }
}
