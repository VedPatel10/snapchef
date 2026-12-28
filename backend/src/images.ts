import sharp from 'sharp'
import { HttpError } from './errors.ts'

const ACCEPTED = new Set(['jpeg', 'png', 'webp'])
const MAX_PIXELS = 25_000_000
// plenty for the AI and the crops, and a full 25 megapixel photo does not fit in memory
const FULL_SIZE = 2400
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
export function takeTurn<T>(work: () => Promise<T>): Promise<T> {
  const result = queue.then(work)
  queue = result.catch(() => {})
  return result
}

export const processPhoto = (input: Buffer) => takeTurn(() => convert(input))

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
    // shrink before turning it upright, turning needs the whole photo in memory
    const small = await image
      .resize(FULL_SIZE, FULL_SIZE, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#fff' })
      .keepExif()
      .jpeg({ quality: 95 })
      .toBuffer()
    const full = await sharp(small).autoOrient().jpeg({ quality: 88 }).toBuffer()
    const thumbnail = await sharp(full)
      .resize(THUMBNAIL_SIZE, THUMBNAIL_SIZE, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 75 })
      .toBuffer()
    return { full, thumbnail }
  } catch {
    throw new HttpError(422, 'damaged_image', 'This photo looks damaged. Try another one.')
  }
}
