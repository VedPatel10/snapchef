import { expect, it } from 'vitest'
import { fromCookbook } from '../src/demo/cookbook.ts'
import { useFirst } from '../src/shelf-life.ts'

it('puts the food that spoils fastest first', () => {
  const food = ['rice', 'broccoli', 'baby spinach', 'Strawberries', 'chicken breasts', 'carrot']
  expect(useFirst(food)).toEqual(['chicken breasts', 'Strawberries', 'baby spinach', 'broccoli'])
})

it.each([
  'chicken stock',
  'cherry tomatoes',
  'fish sauce',
  'frozen spinach',
  'canned salmon',
  '蛋',
])('does not list %s', (name) => expect(useFirst([name])).toEqual([]))

it('handles unusual plurals', () => {
  expect(useFirst(['peaches', 'cherries'])).toEqual(['cherries', 'peaches'])
})

it('prefers saved recipes that use food which spoils fast', () => {
  const [first] = fromCookbook(['egg', 'avocado', 'bread', 'rice', 'soy sauce', 'spring onion'])
  expect(first!.uses).toContain('avocado')
})
