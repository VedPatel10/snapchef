import type { Recipe } from '../src/ai/types.ts'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { HttpError } from '../src/errors.ts'
import { recipeSchema } from '../src/ai/types.ts'
import { COOKBOOK, fromCookbook } from '../src/demo/cookbook.ts'
import { sameIngredient } from '../src/names.ts'
import { Samples } from '../src/demo/samples.ts'
import { FakeChef, solidImage, testApp } from './helpers.ts'

const id = 'b'.repeat(64)
const samples = new Samples([
  { id, name: 'Eggs', ingredients: ['egg', 'tomato'], boxes: { egg: [0, 0, 1, 1] } },
])

describe('demo mode', () => {
  it('goes from a sample photo to saved recipes without AI', async () => {
    const { app } = testApp({}, null, samples)
    expect((await request(app).get('/api/health')).body.mode).toBe('demo')
    const list = await request(app).get('/api/samples')
    expect(list.body.samples[0]).toMatchObject({ id, name: 'Eggs' })
    const found = await request(app).post(`/api/photos/${id}/ingredients`)
    expect(found.body).toEqual({
      ingredients: ['egg', 'tomato'],
      extras: [],
      looks: {},
      questions: [],
      source: 'saved',
    })
    const res = await request(app)
      .post('/api/recipes')
      .send({ ingredients: found.body.ingredients })
    expect(res.body.source).toBe('saved')
    expect(res.body.recipes[0].title).toBe('Vegetable omelette')
    const boxes = await request(app).post(`/api/photos/${id}/boxes`)
    expect(boxes.body).toEqual({ boxes: { egg: [0, 0, 1, 1] } })
    const seen = ['Vegetable omelette']
    const more = await request(app)
      .post('/api/recipes')
      .send({ ingredients: ['egg'], seen })
    expect(more.body.recipes.map((r: Recipe) => r.title)).not.toContain('Vegetable omelette')
  })

  it('refuses uploads without storing them', async () => {
    const { app, storage } = testApp({}, null, samples)
    const res = await request(app)
      .post('/api/photos')
      .attach('photo', await solidImage().jpeg().toBuffer(), 'a.jpg')
    expect(res.body.error.code).toBe('demo_only')
    expect(await storage.exists('photos')).toBe(false)
  })

  it('uses saved recipes when the AI is down', async () => {
    const chef = new FakeChef()
    chef.suggestRecipes = async () => {
      throw new HttpError(502, 'ai_unavailable', 'down')
    }
    const res = await request(testApp({}, chef).app)
      .post('/api/recipes')
      .send({ ingredients: ['egg'] })
    expect(res.body.source).toBe('saved')
  })

  it('uses saved recipes when the daily AI limit is reached', async () => {
    const chef = new FakeChef()
    const { app } = testApp({ AI_DAILY_LIMIT: '0' }, chef)
    const res = await request(app)
      .post('/api/recipes')
      .send({ ingredients: ['egg'] })
    expect(res.body.source).toBe('saved')
    expect(chef.calls).toBe(0)
  })
})

describe('bundled samples', () => {
  it('load and each lead to at least two recipes that need two or fewer extras', async () => {
    const { storage } = testApp()
    const bundled = await Samples.load('samples', storage)
    const list = await bundled.list(storage)
    expect(list).toHaveLength(4)
    for (const { id } of list) {
      const easy = fromCookbook(bundled.get(id)!.ingredients).filter((r) => r.missing.length <= 2)
      expect(easy.length).toBeGreaterThanOrEqual(2)
    }
  })
})

describe('cookbook', () => {
  it.each([
    ['tomatoes', 'tomato', true],
    ['red onion', 'onion', true],
    ['Eggs', 'egg', true],
    ['eggplant', 'egg', false],
    ['', 'egg', false],
  ])('matches %j with %j: %s', (a, b, expected) => expect(sameIngredient(a, b)).toBe(expected))

  it('returns nothing when no recipe fits', () => expect(fromCookbook(['chocolate'])).toEqual([]))

  it('only holds recipes in the format the app expects', () => {
    for (const { ingredients, ...r } of COOKBOOK)
      recipeSchema.parse({ ...r, uses: ingredients, missing: [] })
  })
})
