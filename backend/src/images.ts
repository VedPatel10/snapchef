import sharp from 'sharp'
import { HttpError } from './errors.ts'

const ACCEPTED = new Set(['jpeg', 'png', 'webp'])
const MAX_PIXELS = 25_000_000
const THUMBNAIL_SIZE = 480

export interface ProcessedPhoto {
  full: Buffer
  thumbnail: Buffer
}

// less memory matters more than speed on a small server
sharp.cache(false)
sharp.concurrency(1)

let queue: Promise<unknown> = Promise.resolve()

// one at a time, a decoded photo can take 100 MB or more
export function processPhoto(input: Buffer): Promise<ProcessedPhoto> {
  const result = queue.then(() => convert(input))
  queue = result.catch(() => {})
  return result
}

// re-encoding also strips metadata like GPS
async function convert(input: Buffer): Promise<ProcessedPhoto> {
  const image = sharp(input, { limitInputPixels: MAX_PIXELS })

  let format: string | undefined
  try {
    format = (await image.metadata()).format
  } catch {
    // handled below
  }
  if (!format || !ACCEPTED.has(format)) {
    throw new HttpError(
      415,
      'unsupported_image',
      'Upload a JPEG, PNG or WebP photo under 25 megapixels.',
    )
  }

  try {
    const upright = image.autoOrient()
    const full = await upright
      .clone()
      .flatten({ background: '#fff' })
      .jpeg({ quality: 88 })
      .toBuffer()
    const thumbnail = await upright
      .clone()
      .resize(THUMBNAIL_SIZE, THUMBNAIL_SIZE, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 75 })
      .toBuffer()
    return { full, thumbnail }
  } catch {
    throw new HttpError(422, 'damaged_image', 'This photo looks damaged. Try another one.')
  }
}
