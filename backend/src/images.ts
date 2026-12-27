import sharp from 'sharp';
import { HttpError } from './errors.ts';

const ACCEPTED = new Set(['jpeg', 'png', 'webp']);
const MAX_PIXELS = 50_000_000;
export const THUMBNAIL_SIZE = 480;

export interface ProcessedPhoto {
  full: Buffer;
  thumbnail: Buffer;
}

/**
 * Checks the real file contents (not the name or claimed type) and re-encodes the photo.
 * Re-encoding also drops metadata, so GPS coordinates from phones are never stored.
 */
export async function processPhoto(input: Buffer): Promise<ProcessedPhoto> {
  const image = sharp(input, { limitInputPixels: MAX_PIXELS });

  let format: string | undefined;
  try {
    format = (await image.metadata()).format;
  } catch {
    // Not an image, or too many pixels. Reported below.
  }
  if (!format || !ACCEPTED.has(format)) {
    throw new HttpError(415, 'unsupported_image', 'Upload a JPEG, PNG or WebP photo under 50 megapixels.');
  }

  try {
    const upright = image.autoOrient();
    const [full, thumbnail] = await Promise.all([
      upright.clone().flatten({ background: '#fff' }).jpeg({ quality: 88 }).toBuffer(),
      upright
        .clone()
        .resize(THUMBNAIL_SIZE, THUMBNAIL_SIZE, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 75 })
        .toBuffer(),
    ]);
    return { full, thumbnail };
  } catch {
    throw new HttpError(422, 'damaged_image', 'This photo looks damaged. Try another one.');
  }
}
