import { words } from './names.ts'

// most days fresh food keeps in a fridge, only food that lasts 5 days or less
// https://www.ndsu.edu/agriculture/extension/publications/food-storage-guide-answers-question
const DAYS: Record<number, string[]> = {
  2: [
    ...['chicken', 'turkey', 'duck', 'ground beef', 'ground pork', 'ground turkey', 'minced beef'],
    ...['fish', 'salmon', 'cod', 'haddock', 'halibut', 'flounder', 'sausage', 'corn on the cob'],
  ],
  3: ['berry', 'strawberry', 'blueberry', 'raspberry', 'blackberry', 'cherry', 'parsley', 'okra'],
  4: ['spinach', 'kale', 'chard', 'collard green', 'asparagus', 'avocado', 'melon', 'ham', 'crab'],
  5: [
    ...['beef', 'pork', 'lamb', 'steak', 'pork chop', 'lamb chop', 'broccoli', 'cauliflower'],
    ...['brussels sprout', 'green bean', 'salad green', 'peach', 'pear', 'plum', 'nectarine'],
  ],
}
const LIMITS = Object.entries(DAYS).flatMap(([days, names]) =>
  names.map((name) => ({ days: Number(days), name: ` ${words(name).join(' ')}` })),
)
const KEEPS = /\b(canned|tinned|jarred|dried|frozen|smoked|pickled|corned)\b/i
const CUT = / (breast|thigh|wing|leg|drumstick|fillet)$/

// matches the end of the name, so "baby spinach" counts but "chicken stock" does not
function daysFresh(name: string): number {
  if (KEEPS.test(name)) return Infinity
  const plain = ` ${words(name).join(' ')}`.replace(CUT, '')
  return Math.min(...LIMITS.filter((l) => plain.endsWith(l.name)).map((l) => l.days))
}

export function useFirst(ingredients: string[]): string[] {
  return ingredients
    .map((name) => ({ name, days: daysFresh(name) }))
    .filter(({ days }) => days < Infinity)
    .sort((a, b) => a.days - b.days)
    .slice(0, 5)
    .map(({ name }) => name)
}
