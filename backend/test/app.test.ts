import { readFileSync } from 'node:fs'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { loadConfig } from '../src/config.ts'
import { testApp } from './helpers.ts'

describe('app', () => {
  it('reports health', async () => {
    const res = await request(testApp().app).get('/api/health')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ status: 'ok', mode: 'live' })
  })

  it('returns a JSON error for unknown routes', async () => {
    const res = await request(testApp().app).get('/api/nope')
    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe('not_found')
  })

  it('rejects malformed JSON without leaking details', async () => {
    const res = await request(testApp().app).post('/api/recipes').type('json').send('{oops')
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('invalid_json')
  })

  it('limits requests per client but never blocks health checks', async () => {
    const app = testApp({ RATE_LIMIT_PER_MINUTE: '2' }).app
    await request(app).get('/api/nope')
    await request(app).get('/api/nope')
    expect((await request(app).get('/api/nope')).status).toBe(429)
    expect((await request(app).get('/api/health')).status).toBe(200)
  })

  it('tells visitors apart behind the proxies in render.yaml, even with a faked address', async () => {
    const yaml = readFileSync(new URL('../../render.yaml', import.meta.url), 'utf8')
    const TRUST_PROXY = yaml.match(/TRUST_PROXY\n\s+value: >-\n((?: {10}.*\n)+)/)![1]!.trim()
    const { app } = testApp({ RATE_LIMIT_PER_MINUTE: '2', TRUST_PROXY })
    const visit = async (chain: string) =>
      (await request(app).get('/api/nope').set('X-Forwarded-For', chain)).status
    // chains seen on Render, through the page and straight to the API
    const page = '172.68.22.110, 172.68.22.110,74.220.48.7, 104.23.243.156, 10.25.96.192'
    const direct = '172.69.130.181, 10.29.36.52'
    expect(await visit(`198.51.100.1, ${page}`)).toBe(404)
    expect(await visit(`203.0.113.7,198.51.100.1, ${direct}`)).toBe(404)
    expect(await visit(`203.0.113.8,198.51.100.1, ${page}`)).toBe(429)
    expect(await visit(`198.51.100.2, ${page}`)).toBe(404)
  })
})

describe('counter', () => {
  it('keeps every count, even when they arrive together', async () => {
    const { app } = testApp()
    const add = (name: string) => request(app).post('/api/count').send({ name })
    const replies = await Promise.all([...Array(20)].map(() => add('visitors')))
    expect(replies.every((r) => r.status === 204)).toBe(true)
    await add('cooks')
    expect((await add('__proto__')).status).toBe(400)
    const { body } = await request(app).get('/api/count')
    expect(body).toEqual({ visitors: 20, cooks: 1, photos: 0, recipes: 0 })
  })
})

describe('config', () => {
  it('names the setting that is wrong', () => {
    expect(() => loadConfig({ PORT: 'abc' })).toThrow(/PORT/)
  })
})
