import { createHash } from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import { HttpError } from './errors.ts';
import { processPhoto } from './images.ts';
import type { Storage } from './storage/types.ts';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export const photoKeys = (id: string) => ({
  full: `photos/${id}/full.jpg`,
  thumbnail: `photos/${id}/thumb.webp`,
});

export function photosRouter(storage: Storage): Router {
  const router = Router();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 0 },
  }).single('photo');

  router.post(
    '/',
    (req, res, next) => {
      upload(req, res, (err: unknown) => {
        if (err instanceof multer.MulterError) {
          return next(
            err.code === 'LIMIT_FILE_SIZE'
              ? new HttpError(413, 'photo_too_large', 'Photos can be up to 10 MB.')
              : new HttpError(400, 'invalid_upload', 'Send one photo in a form field named "photo".'),
          );
        }
        if (err) return next(new HttpError(400, 'invalid_upload', 'The upload could not be read.'));
        next();
      });
    },
    async (req, res) => {
      if (!req.file) {
        throw new HttpError(400, 'missing_photo', 'Send one photo in a form field named "photo".');
      }

      // The id is a hash of the contents, so the same photo is stored and analysed only once.
      const id = createHash('sha256').update(req.file.buffer).digest('hex');
      const keys = photoKeys(id);

      // The full photo is written last, so finding it means both files are in place.
      const alreadyStored = await storage.exists(keys.full);
      if (!alreadyStored) {
        const photo = await processPhoto(req.file.buffer);
        await storage.put(keys.thumbnail, photo.thumbnail, 'image/webp');
        await storage.put(keys.full, photo.full, 'image/jpeg');
      }

      const [imageUrl, thumbnailUrl] = await Promise.all([storage.url(keys.full), storage.url(keys.thumbnail)]);
      res.status(alreadyStored ? 200 : 201).json({ id, imageUrl, thumbnailUrl });
    },
  );

  return router;
}
