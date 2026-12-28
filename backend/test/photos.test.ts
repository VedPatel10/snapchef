import { utimes } from 'node:fs/promises'
import request from 'supertest'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { MAX_UPLOAD_BYTES } from '../src/photos.ts'
import { solidImage, testApp } from './helpers.ts'

describe('POST /api/photos', () => {
  it('stores the photo with a small WebP thumbnail that can be loaded', async () => {
    const { app } = testApp()
    const res = await request(app)
      .post('/api/photos')
      .attach('photo', await solidImage().jpeg().toBuffer(), 'a.jpg')
    expect(res.status).toBe(201)
    expect(res.body.id).toMatch(/^[a-f0-9]{64}$/)

    const thumb = await request(app).get(res.body.thumbnailUrl).buffer().parse(binary)
    expect(thumb.headers['content-type']).toBe('image/webp')
    expect(await sharp(thumb.body).metadata()).toMatchObject({
      format: 'webp',
      width: 480,
      height: 320,
    })
    expect((await request(app).get(res.body.imageUrl)).status).toBe(200)
  })

  it('returns the same id when the same photo is uploaded again', async () => {
    const { app } = testApp()
    const photo = await solidImage().png().toBuffer()
    const first = await request(app).post('/api/photos').attach('photo', photo, 'a.png')
    const second = await request(app).post('/api/photos').attach('photo', photo, 'b.png')
    expect(second.status).toBe(200)
    expect(second.body.id).toBe(first.body.id)
  })

  it('strips metadata and applies the phone rotation', async () => {
    const { app, storage } = testApp()
    const photo = await solidImage(600, 400)
      .withExif({ IFD0: { Make: 'SecretPhone' } })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer()
    expect((await sharp(photo).metadata()).exif).toBeDefined()
    const res = await request(app).post('/api/photos').attach('photo', photo, 'a.jpg')
    const stored = await sharp((await storage.get(`photos/${res.body.id}/full.jpg`))!).metadata()
    expect(stored.exif).toBeUndefined()
    expect(stored).toMatchObject({ width: 400, height: 600 })
  })

  it('rejects a file that only claims to be an image', async () => {
    const res = await request(testApp().app)
      .post('/api/photos')
      .attach('photo', Buffer.from('<script>'), { filename: 'a.jpg', contentType: 'image/jpeg' })
    expect(res.status).toBe(415)
  })

  it('rejects image types outside the allowed list', async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>')
    const res = await request(testApp().app).post('/api/photos').attach('photo', svg, 'a.svg')
    expect(res.status).toBe(415)
  })

  it('rejects a truncated photo', async () => {
    const photo = await solidImage().png().toBuffer()
    const res = await request(testApp().app)
      .post('/api/photos')
      .attach('photo', photo.subarray(0, photo.length / 2), 'a.png')
    expect(res.status).toBe(422)
  })

  it('rejects photos over the size limit', async () => {
    const res = await request(testApp().app)
      .post('/api/photos')
      .attach('photo', Buffer.alloc(MAX_UPLOAD_BYTES + 1), 'a.jpg')
    expect(res.status).toBe(413)
  })

  it('explains a missing photo or wrong field name', async () => {
    const { app } = testApp()
    expect((await request(app).post('/api/photos')).body.error.code).toBe('missing_photo')
    const wrong = await request(app).post('/api/photos').attach('file', Buffer.from('x'), 'a.jpg')
    expect(wrong.body.error.code).toBe('invalid_upload')
  })
})

describe('LocalStorage', () => {
  it('deletes only old photos', async () => {
    const { storage } = testApp()
    await storage.put('photos/old/full.jpg', Buffer.from('x'), 'image/jpeg')
    await storage.put('photos/new/full.jpg', Buffer.from('x'), 'image/jpeg')
    await utimes(`${storage.root}/photos/old`, 0, 0)
    await storage.deleteOlderThan('photos', 60_000)
    expect(await storage.exists('photos/old')).toBe(false)
    expect(await storage.exists('photos/new/full.jpg')).toBe(true)
  })

  it('refuses keys outside its folder', async () => {
    await expect(testApp().storage.get('../secret')).rejects.toThrow(/escapes/)
  })
})

function binary(res: request.Response, done: (err: Error | null, body: Buffer) => void) {
  const chunks: Buffer[] = []
  const stream = res as unknown as NodeJS.ReadableStream
  stream.on('data', (c: Buffer) => chunks.push(c))
  stream.on('end', () => done(null, Buffer.concat(chunks)))
}
