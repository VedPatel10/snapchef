import { Router } from 'express'
import { ipKeyGenerator } from 'express-rate-limit'
import multer from 'multer'
import type { Kitchen } from './ai/kitchen.ts'
import { HttpError } from './errors.ts'
import type { Samples } from './demo/samples.ts'
import { photoKeys, savePhoto } from './photo-store.ts'
import type { Storage } from './storage/types.ts'

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
// more takes the AI too long
const MAX_BOXES = 24

const demoOnly = () =>
  new HttpError(
    503,
    'demo_only',
    'This demo only reads the sample photos. You can also type ingredients in.',
  )

export function photosRouter(storage: Storage, kitchen: Kitchen | null, samples: Samples): Router {
  const router = Router()
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 0 },
  }).single('photo')

  router.post(
    '/',
    (req, res, next) => {
      if (!kitchen) throw demoOnly()
      upload(req, res, (err: unknown) => {
        if (err instanceof multer.MulterError) {
          return next(
            err.code === 'LIMIT_FILE_SIZE'
              ? new HttpError(413, 'photo_too_large', 'Photos can be up to 10 MB.')
              : new HttpError(
                  400,
                  'invalid_upload',
                  'Send one photo in a form field named "photo".',
                ),
          )
        }
        if (err) return next(new HttpError(400, 'invalid_upload', 'The upload could not be read.'))
        next()
      })
    },
    async (req, res) => {
      if (!req.file) {
        throw new HttpError(400, 'missing_photo', 'Send one photo in a form field named "photo".')
      }

      const { id, created } = await savePhoto(storage, req.file.buffer)
      const keys = photoKeys(id)
      const [imageUrl, thumbnailUrl] = await Promise.all([
        storage.url(keys.full),
        storage.url(keys.thumbnail),
      ])
      res.status(created ? 201 : 200).json({ id, imageUrl, thumbnailUrl })
    },
  )

  router.post('/:id/ingredients', async (req, res) => {
    const { id } = req.params
    const sample = samples.get(id)
    if (sample) {
      const { ingredients } = sample
      res.json({ ingredients, extras: [], looks: {}, questions: [], source: 'saved' })
      return
    }
    const photo = await stored(id)
    const found = await kitchen!.findIngredients(id, photo, ipKeyGenerator(req.ip ?? ''))
    res.json({ ...found, source: 'ai' })
  })

  // separate, so the list can be shown before the crops are ready
  router.post('/:id/boxes', async (req, res) => {
    const { id } = req.params
    const sample = samples.get(id)
    if (sample) return void res.json({ boxes: sample.boxes })
    const photo = await stored(id)
    const { looks, questions } = await kitchen!.findIngredients(
      id,
      photo,
      ipKeyGenerator(req.ip ?? ''),
    )
    const items = [
      ...questions.map((q) => [q.options.join('/'), q.looks]),
      ...Object.entries(looks),
    ].slice(0, MAX_BOXES)
    res.json({ boxes: await kitchen!.locate(id, photo, Object.fromEntries(items)) })
  })

  async function stored(id: string): Promise<Buffer> {
    if (!kitchen) throw demoOnly()
    const photo = /^[a-f0-9]{64}$/.test(id) ? await storage.get(photoKeys(id).full) : null
    if (!photo)
      throw new HttpError(404, 'photo_not_found', 'That photo was not found. Upload it again.')
    return photo
  }

  return router
}
