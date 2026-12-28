import { expect, it } from 'vitest'
import { checkRecipe } from '../src/ai/check.ts'
import { COOKBOOK } from '../src/demo/cookbook.ts'
import { sameName } from '../src/names.ts'

const check = (have: string[], uses: string[], missing: string[], step: string) => {
  const recipe = { title: 'x', description: '', minutes: 5, uses, missing, steps: [step] }
  const checked = checkRecipe(recipe, have)
  return { uses: checked.uses, missing: checked.missing }
}

it('adds food that is only mentioned in the steps', () => {
  expect(
    check(['egg', 'spring onion'], ['egg'], [], 'Fry the eggs in butter, top with scallions.'),
  ).toEqual({ uses: ['egg', 'spring onion'], missing: ['butter'] })
})

it('moves food the cook does not have to the buy list', () => {
  expect(check(['egg'], ['egg', 'feta'], [], 'Mix.')).toEqual({ uses: ['egg'], missing: ['feta'] })
})

it('does not list owned food, pantry basics or filler as things to buy', () => {
  const missing = ['Eggs', 'Rice', 'salt', 'pantry staples implied', 'coconut milk']
  expect(check(['egg', 'coconut', 'rice'], ['egg'], missing, 'Heat oil, add salt.')).toEqual({
    uses: ['egg', 'rice'],
    missing: ['coconut milk'],
  })
})

it('understands that a specific name covers the short one, but not the reverse', () => {
  const step = 'Fry the onion, then pour in the coconut milk.'
  expect(check(['red onion', 'coconut'], ['red onion', 'coconut'], [], step).missing).toEqual([
    'coconut milk',
  ])
})

it.each([
  ['scallions', 'spring onion'],
  ['green onion', 'spring onion'],
  ['coriander', 'cilantro'],
  ['prawns', 'shrimp'],
])('treats %s and %s as the same food', (a, b) => expect(sameName(a, b)).toBe(true))

it('finds nothing wrong with the saved recipes', () => {
  for (const { ingredients, ...rest } of COOKBOOK) {
    const checked = checkRecipe({ ...rest, uses: ingredients, missing: [] }, ingredients)
    expect([rest.title, checked.missing]).toEqual([rest.title, []])
  }
})

it('does not promise less time than the steps take', () => {
  const steps = ['Fry for 4 minutes.', 'Bake for 10 minutes.']
  const recipe = { title: 'T', description: '', uses: [], missing: [], steps }
  expect(checkRecipe({ ...recipe, minutes: 1 }, []).minutes).toBe(14)
  expect(checkRecipe({ ...recipe, minutes: 25 }, []).minutes).toBe(25)
})
