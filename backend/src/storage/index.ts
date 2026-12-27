import type { Config } from '../config.ts';
import { LocalStorage } from './local.ts';
import { S3Storage } from './s3.ts';
import type { Storage } from './types.ts';

export function createStorage(config: Config): Storage {
  if (config.S3_BUCKET) {
    return new S3Storage({ bucket: config.S3_BUCKET, region: config.S3_REGION, endpoint: config.S3_ENDPOINT });
  }
  return new LocalStorage(config.DATA_DIR, config.PUBLIC_URL);
}
