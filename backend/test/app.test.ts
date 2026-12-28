import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.ts';
import { testApp } from './helpers.ts';

describe('app', () => {
  it('reports health', async () => {
    const res = await request(testApp().app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', mode: 'live' });
  });

  it('returns a JSON error for unknown routes', async () => {
    const res = await request(testApp().app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('not_found');
  });

  it('rejects malformed JSON without leaking details', async () => {
    const res = await request(testApp().app)
      .post('/api/recipes')
      .type('json')
      .send('{oops');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_json');
  });

  it('limits requests per client but never blocks health checks', async () => {
    const app = testApp({ RATE_LIMIT_PER_MINUTE: '2' }).app;
    await request(app).get('/api/nope');
    await request(app).get('/api/nope');
    expect((await request(app).get('/api/nope')).status).toBe(429);
    expect((await request(app).get('/api/health')).status).toBe(200);
  });
});

describe('config', () => {
  it('names the setting that is wrong', () => {
    expect(() => loadConfig({ PORT: 'abc' })).toThrow(/PORT/);
  });
});
