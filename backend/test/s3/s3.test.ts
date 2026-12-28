import { CreateBucketCommand, S3Client } from '@aws-sdk/client-s3'
import request from 'supertest'
import { beforeAll, describe, expect, it } from 'vitest'
import { Kitchen } from '../../src/ai/kitchen.ts'
import { createApp } from '../../src/app.ts'
import { loadConfig } from '../../src/config.ts'
import { Samples } from '../../src/demo/samples.ts'
import { S3Storage } from '../../src/storage/s3.ts'
import { FakeChef, solidImage } from '../helpers.ts'

const endpoint = process.env['S3_TEST_ENDPOINT'] ?? 'http://127.0.0.1:5555'
const bucket = `snapchef-test-${Date.now()}`
process.env['AWS_ACCESS_KEY_ID'] = 'test'
process.env['AWS_SECRET_ACCESS_KEY'] = 'test'

describe('S3Storage', () => {
  const storage = new S3Storage({ bucket, region: 'us-east-1', endpoint })

  beforeAll(async () => {
    const client = new S3Client({ region: 'us-east-1', endpoint, forcePathStyle: true })
    await client.send(new CreateBucketCommand({ Bucket: bucket }))
  })

  it('reads back what it stored', async () => {
    await storage.put('a/b.txt', Buffer.from('hello'), 'text/plain')
    expect((await storage.get('a/b.txt'))?.toString()).toBe('hello')
    expect(await storage.exists('a/b.txt')).toBe(true)
  })

  it('treats a missing key as empty rather than an error', async () => {
    expect(await storage.get('missing')).toBeNull()
    expect(await storage.exists('missing')).toBe(false)
  })

  it('serves an uploaded photo through an expiring link', async () => {
    const kitchen = new Kitchen({
      chefs: [new FakeChef()],
      storage,
      dailyLimit: 1,
      visitorLimit: 1,
    })
    const app = createApp({ config: loadConfig({}), storage, kitchen, samples: new Samples([]) })
    const res = await request(app)
      .post('/api/photos')
      .attach('photo', await solidImage().jpeg().toBuffer(), 'a.jpg')
    expect(res.status).toBe(201)
    expect(new URL(res.body.thumbnailUrl).searchParams.get('X-Amz-Expires')).toBe('3600')
    const thumb = await fetch(res.body.thumbnailUrl)
    expect(thumb.status).toBe(200)
    expect(thumb.headers.get('content-type')).toBe('image/webp')
  })
})
