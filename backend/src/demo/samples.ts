import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { ingredientName } from '../ai/types.ts';
import { photoKeys, savePhoto } from '../photo-store.ts';
import type { Storage } from '../storage/types.ts';

const manifestSchema = z.array(z.object({ file: z.string(), name: z.string(), ingredients: z.array(ingredientName).min(1) }));

export interface Sample {
  id: string;
  name: string;
  ingredients: string[];
}

/** Sample photos whose ingredients were labelled by hand, so they work without an AI key. */
export class Samples {
  readonly #byId: Map<string, Sample>;

  constructor(samples: Sample[]) {
    this.#byId = new Map(samples.map((s) => [s.id, s]));
  }

  static async load(dir: string, storage: Storage): Promise<Samples> {
    const manifest = manifestSchema.parse(JSON.parse(await readFile(join(dir, 'samples.json'), 'utf8')));
    const samples: Sample[] = [];
    for (const { file, name, ingredients } of manifest) {
      const { id } = await savePhoto(storage, await readFile(join(dir, file)));
      samples.push({ id, name, ingredients });
    }
    return new Samples(samples);
  }

  get(id: string): Sample | undefined {
    return this.#byId.get(id);
  }

  async list(storage: Storage) {
    return Promise.all(
      [...this.#byId.values()].map(async ({ id, name }) => {
        const keys = photoKeys(id);
        const [imageUrl, thumbnailUrl] = await Promise.all([storage.url(keys.full), storage.url(keys.thumbnail)]);
        return { id, name, imageUrl, thumbnailUrl };
      }),
    );
  }
}
