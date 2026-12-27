import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { loadConfig } from '../src/config.ts';

describe('app', () => {
  it('reports health', async () => {
    const res = await request(createApp({ config: loadConfig({}) })).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('returns a JSON error for unknown routes', async () => {
    const res = await request(createApp({ config: loadConfig({}) })).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('not_found');
  });

  it('rejects malformed JSON without leaking details', async () => {
    const res = await request(createApp({ config: loadConfig({}) }))
      .post('/api/recipes')
      .type('json')
      .send('{oops');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_json');
  });

  it('limits requests per client but never blocks health checks', async () => {
    const app = createApp({ config: loadConfig({ RATE_LIMIT_PER_MINUTE: '2' }) });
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
