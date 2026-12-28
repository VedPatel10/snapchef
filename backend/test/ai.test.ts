import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import request from 'supertest'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { Kitchen } from '../src/ai/kitchen.ts'
import { OpenAiChef } from '../src/ai/openai.ts'
import type { Box, Chef } from '../src/ai/types.ts'
import { HttpError } from '../src/errors.ts'
import { FakeChef, solidImage, testApp } from './helpers.ts'

const recipe = {
  title: 'Omelette',
  description: 'Quick.',
  minutes: 10,
  uses: ['egg'],
  missing: [],
  steps: ['Cook.'],
}

describe('photo to recipes', () => {
  it('finds ingredients once per photo, then suggests recipes', async () => {
    const chef = new FakeChef()
    const { app } = testApp({}, chef)
    const { body } = await request(app)
      .post('/api/photos')
      .attach('photo', await solidImage().jpeg().toBuffer(), 'a.jpg')

    const first = await request(app).post(`/api/photos/${body.id}/ingredients`)
    expect(first.body.ingredients).toEqual(['egg', 'spinach'])
    await request(app).post(`/api/photos/${body.id}/ingredients`)
    expect(chef.calls).toBe(1)

    const res = await request(app)
      .post('/api/recipes')
      .send({ ingredients: first.body.ingredients })
    expect(res.body.recipes[0].title).toBe('Omelette')
  })

  it('locates food once per photo without using up a try', async () => {
    class Pointer extends FakeChef {
      readonly canLocate = true
      override async locate(_photo: Buffer, looks: Record<string, string>) {
        this.calls++
        return Object.fromEntries(Object.keys(looks).map((name) => [name, [0, 0, 1, 1] as Box]))
      }
      override async findIngredients() {
        this.calls++
        const questions = [{ looks: 'red pack', options: ['steak', 'ham'] }]
        return { ingredients: ['egg'], extras: [], looks: { egg: 'brown' }, questions }
      }
    }
    const chef = new Pointer()
    const { app } = testApp({ AI_VISITOR_LIMIT: '1' }, chef)
    const { body } = await request(app)
      .post('/api/photos')
      .attach('photo', await solidImage().jpeg().toBuffer(), 'a.jpg')
    for (let i = 0; i < 2; i++) {
      const res = await request(app).post(`/api/photos/${body.id}/boxes`)
      expect(res.body.boxes).toEqual({ 'steak/ham': [0, 0, 1, 1], egg: [0, 0, 1, 1] })
    }
    expect(chef.calls).toBe(2)
  })

  it('returns no boxes when no AI can point', async () => {
    const { app } = testApp()
    const { body } = await request(app)
      .post('/api/photos')
      .attach('photo', await solidImage().jpeg().toBuffer(), 'a.jpg')
    const res = await request(app).post(`/api/photos/${body.id}/boxes`)
    expect(res.body).toEqual({ boxes: {} })
  })

  it('returns 404 for unknown and malformed photo ids', async () => {
    const { app } = testApp()
    expect((await request(app).post(`/api/photos/${'a'.repeat(64)}/ingredients`)).status).toBe(404)
    expect((await request(app).post('/api/photos/..%2Fusage/ingredients')).status).toBe(404)
  })

  it.each([{}, { ingredients: [] }, { ingredients: ['x'.repeat(61)] }, { ingredients: 'egg' }])(
    'rejects bad ingredient lists: %j',
    async (body) => {
      expect((await request(testApp().app).post('/api/recipes').send(body)).status).toBe(400)
    },
  )

  it('does not publish cache or usage files', async () => {
    const { app, storage } = testApp()
    await storage.put('usage/x.json', Buffer.from('{}'), 'application/json')
    expect((await request(app).get('/files/usage/x.json')).status).toBe(404)
    expect((await request(app).get('/files/photos/..%2Fusage/x.json')).status).not.toBe(200)
  })
})

describe('Kitchen', () => {
  it('shares one AI call between identical requests made at the same time', async () => {
    const chef = new FakeChef()
    const { kitchen } = testApp({}, chef)
    await Promise.all([
      kitchen!.suggestRecipes(['egg', 'rice'], 'a'),
      kitchen!.suggestRecipes(['rice', 'egg', 'egg'], 'b'),
    ])
    expect(chef.calls).toBe(1)
  })

  it('enforces the daily limit under parallel requests, survives a restart, and resets the next day', async () => {
    const chef = new FakeChef()
    const { storage } = testApp()
    let now = new Date('2026-12-27T12:00:00Z')
    const open = () =>
      new Kitchen({ chefs: [chef], storage, dailyLimit: 2, visitorLimit: 9, now: () => now })

    const kitchen = open()
    const results = await Promise.allSettled(
      ['a', 'b', 'c', 'd'].map((i) => kitchen.suggestRecipes([i], 'a')),
    )
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(2)
    await expect(open().suggestRecipes(['e'], 'a')).rejects.toMatchObject({ code: 'daily_limit' })

    now = new Date('2026-12-28T00:00:01Z')
    await expect(open().suggestRecipes(['e'], 'a')).resolves.toBeDefined()
    expect(chef.calls).toBe(3)
  })
})

describe('backup AI', () => {
  class OtherChef extends FakeChef {
    override readonly id: string = 'other'
  }
  class BrokenChef extends FakeChef {
    override readonly id = 'broken'
    override async suggestRecipes(): Promise<never> {
      this.calls++
      throw new HttpError(503, 'ai_busy', 'Busy.')
    }
  }
  const open = (chefs: Chef[], dailyLimit = 9) =>
    new Kitchen({ chefs, storage: testApp().storage, dailyLimit, visitorLimit: 1 })

  it('uses the next AI when one fails, as one try, and remembers the answer', async () => {
    const [broken, other] = [new BrokenChef(), new OtherChef()]
    const kitchen = open([broken, other])
    await kitchen.suggestRecipes(['egg'], 'a')
    await kitchen.suggestRecipes(['egg'], 'a')
    expect([broken.calls, other.calls]).toEqual([1, 1])
  })

  it('leaves the backup alone while the first AI works, until its daily limit', async () => {
    const [first, other] = [new FakeChef(), new OtherChef()]
    const kitchen = open([first, other], 1)
    await kitchen.suggestRecipes(['egg'], 'a')
    expect([first.calls, other.calls]).toEqual([1, 0])
    await kitchen.suggestRecipes(['rice'], 'b')
    expect([first.calls, other.calls]).toEqual([1, 1])
  })

  it('lets an AI have its own daily limit', async () => {
    class SmallChef extends OtherChef {
      readonly dailyLimit = 0
    }
    const [small, backup] = [new SmallChef(), new FakeChef()]
    await open([small, backup]).suggestRecipes(['egg'], 'a')
    expect([small.calls, backup.calls]).toEqual([0, 1])
  })

  it('reports the problem when every AI fails', async () => {
    await expect(open([new BrokenChef()]).suggestRecipes(['egg'], 'a')).rejects.toMatchObject({
      code: 'ai_busy',
    })
  })
})

describe('visitor limit', () => {
  it('stops one visitor without blocking others, and does not count cached answers', async () => {
    const { kitchen } = testApp({ AI_VISITOR_LIMIT: '1' })
    await kitchen!.suggestRecipes(['egg'], 'a')
    await kitchen!.suggestRecipes(['egg'], 'a')
    await expect(kitchen!.suggestRecipes(['rice'], 'a')).rejects.toMatchObject({
      code: 'daily_limit',
    })
    await expect(kitchen!.suggestRecipes(['rice'], 'b')).resolves.toBeDefined()
  })
})

describe('OpenAiChef', () => {
  afterEach(() => vi.restoreAllMocks())

  async function chefWith(reply: { status?: number; content?: string }, options = {}) {
    const requests: any[] = []
    const server = createServer(async (req, res) => {
      let body = ''
      for await (const chunk of req) body += chunk
      requests.push(JSON.parse(body))
      res.writeHead(reply.status ?? 200, {
        'content-type': 'application/json',
        'retry-after-ms': '1',
      })
      res.end(
        JSON.stringify({ choices: [{ message: { role: 'assistant', content: reply.content } }] }),
      )
    })
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
    onTestFinished(() => void server.close())
    const { port } = server.address() as AddressInfo
    return {
      chef: new OpenAiChef({
        apiKey: 'test',
        model: 'm',
        reasoning: 'none',
        baseURL: `http://127.0.0.1:${port}`,
        ...options,
      }),
      requests,
    }
  }

  it('sends the photo with a JSON schema and sorts the answer', async () => {
    const item = (looks: string, foods: string[], kind = 'main') => ({ looks, foods, kind })
    const items = [
      item('jar', ['jam'], 'extra'),
      item('carton', [' Egg ']),
      item('brown eggs', ['egg']),
      item('red bottle', ['ketchup', 'hot sauce'], 'extra'),
      item('red package', ['Meat']),
      item('pink package', ['meat']),
      item('green pack', ['cucumber', 'zucchini']),
      item('dark box', []),
      item('bag', ['vegetable']),
    ]
    const { chef, requests } = await chefWith({ content: JSON.stringify({ items }) })
    expect(await chef.findIngredients(await solidImage().jpeg().toBuffer())).toEqual({
      ingredients: ['egg', 'jam'],
      extras: ['jam'],
      looks: { egg: 'carton', jam: 'jar' },
      questions: [
        { looks: 'red package', options: ['ground beef', 'steak', 'pork', 'chicken'] },
        { looks: 'green pack', options: ['cucumber', 'zucchini'] },
      ],
    })
    expect(requests[0].messages[1].content[0].image_url.url).toMatch(/^data:image\/jpeg;base64,/)
    expect(requests[0].reasoning_effort).toBe('none')
    expect(requests[0].response_format.json_schema.schema.properties.items.type).toBe('array')
  })

  it('looks at close-ups only when asked to', async () => {
    const { chef, requests } = await chefWith({ content: '{"items":[]}' }, { closeUps: true })
    await chef.findIngredients(await solidImage().jpeg().toBuffer())
    expect(requests).toHaveLength(3)
    const plain = await chefWith({ content: '{"items":[]}' })
    await plain.chef.findIngredients(await solidImage().jpeg().toBuffer())
    expect(plain.requests).toHaveLength(1)
  })

  it('turns places into boxes and drops the ones that make no sense', async () => {
    const items = [
      { name: 'egg', box_2d: [100, 200, 300, 400] },
      { name: 'egg', box_2d: [0, 0, 10, 10] },
      { name: 'milk', box_2d: [500, 900, 700, 1200] },
      { name: 'jam', box_2d: [300, 300, 100, 100] },
      { name: 'cat', box_2d: [0, 0, 10, 10] },
    ]
    const { chef } = await chefWith({ content: JSON.stringify({ items }) })
    const looks = { egg: 'brown', milk: 'white jug', jam: 'jar' }
    expect(await chef.locate(await solidImage().jpeg().toBuffer(), looks)).toEqual({
      egg: [0.2, 0.1, 0.4, 0.3],
      milk: [0.9, 0.5, 1, 0.7],
    })
  })

  it('returns validated recipes', async () => {
    const { chef } = await chefWith({ content: JSON.stringify({ recipes: [recipe] }) })
    expect(await chef.suggestRecipes(['egg'], [])).toEqual([recipe])
  })

  it('never tells the cook to buy something they have', async () => {
    const wrong = { ...recipe, uses: ['egg'], missing: ['Eggs', 'coconut milk', 'Rice'] }
    const { chef } = await chefWith({ content: JSON.stringify({ recipes: [wrong] }) })
    const [fixed] = await chef.suggestRecipes(['egg', 'coconut', 'rice'], [])
    expect(fixed).toMatchObject({ uses: ['egg', 'rice'], missing: ['coconut milk'] })
  })

  it.each([
    ['not JSON', { content: 'Sure! Here you go' }, 'ai_bad_reply'],
    ['the wrong shape', { content: '{"recipes":[{"title":"x"}]}' }, 'ai_bad_reply'],
    ['a rate limit', { status: 429 }, 'ai_busy'],
    ['a server error', { status: 500 }, 'ai_unavailable'],
  ])('turns %s into a clear error', async (_name, reply, code) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { chef } = await chefWith(reply)
    await expect(chef.suggestRecipes(['egg'], [])).rejects.toMatchObject({ code })
  })
})
