import { createHash } from 'node:crypto'
import { processPhoto } from './images.ts'
import type { Storage } from './storage/types.ts'

type Folder = 'photos' | 'samples'

// photos are deleted after a day, samples stay
export const photoKeys = (id: string, folder: Folder = 'photos') => ({
  full: `${folder}/${id}/full.jpg`,
  thumbnail: `${folder}/${id}/thumb.webp`,
})

export async function savePhoto(
  storage: Storage,
  upload: Buffer,
  folder: Folder = 'photos',
): Promise<{ id: string; created: boolean }> {
  // content hash, so duplicates are only stored once
  const id = createHash('sha256').update(upload).digest('hex')
  const keys = photoKeys(id, folder)

  // full is written last, so if it exists both do
  if (await storage.exists(keys.full)) return { id, created: false }
  const photo = await processPhoto(upload)
  await storage.put(keys.thumbnail, photo.thumbnail, 'image/webp')
  await storage.put(keys.full, photo.full, 'image/jpeg')
  return { id, created: true }
}
