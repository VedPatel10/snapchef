import { createHash } from 'node:crypto';
import { processPhoto } from './images.ts';
import type { Storage } from './storage/types.ts';

export const photoKeys = (id: string) => ({
  full: `photos/${id}/full.jpg`,
  thumbnail: `photos/${id}/thumb.webp`,
});

export async function savePhoto(storage: Storage, upload: Buffer): Promise<{ id: string; created: boolean }> {
  // The id is a hash of the contents, so the same photo is stored and analysed only once.
  const id = createHash('sha256').update(upload).digest('hex');
  const keys = photoKeys(id);

  // The full photo is written last, so finding it means both files are in place.
  if (await storage.exists(keys.full)) return { id, created: false };
  const photo = await processPhoto(upload);
  await storage.put(keys.thumbnail, photo.thumbnail, 'image/webp');
  await storage.put(keys.full, photo.full, 'image/jpeg');
  return { id, created: true };
}
