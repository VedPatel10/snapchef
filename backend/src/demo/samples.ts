import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import { ingredientName, type Boxes } from '../ai/types.ts'
import { photoKeys, savePhoto } from '../photo-store.ts'
import type { Storage } from '../storage/types.ts'

const manifestSchema = z.array(
  z.object({
    file: z.string(),
    name: z.string(),
    ingredients: z.array(ingredientName).min(1),
    boxes: z.record(z.string(), z.tuple([z.number(), z.number(), z.number(), z.number()])),
  }),
)

export interface Sample {
  id: string
  name: string
  ingredients: string[]
  boxes: Boxes
}

// labelled by hand, no AI needed
export class Samples {
  readonly #byId: Map<string, Sample>

  constructor(samples: Sample[]) {
    this.#byId = new Map(samples.map((s) => [s.id, s]))
  }

  static async load(dir: string, storage: Storage): Promise<Samples> {
    const manifest = manifestSchema.parse(
      JSON.parse(await readFile(join(dir, 'samples.json'), 'utf8')),
    )
    const samples: Sample[] = []
    for (const { file, name, ingredients, boxes } of manifest) {
      const { id } = await savePhoto(storage, await readFile(join(dir, file)), 'samples')
      samples.push({ id, name, ingredients, boxes })
    }
    return new Samples(samples)
  }

  get(id: string): Sample | undefined {
    return this.#byId.get(id)
  }

  async list(storage: Storage) {
    return Promise.all(
      [...this.#byId.values()].map(async ({ id, name }) => {
        const keys = photoKeys(id, 'samples')
        const [imageUrl, thumbnailUrl] = await Promise.all([
          storage.url(keys.full),
          storage.url(keys.thumbnail),
        ])
        return { id, name, imageUrl, thumbnailUrl }
      }),
    )
  }
}
