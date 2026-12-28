import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { onTestFinished } from 'vitest'
import { Kitchen } from '../src/ai/kitchen.ts'
import type { Boxes, Chef, Found } from '../src/ai/types.ts'
import { createApp } from '../src/app.ts'
import { loadConfig } from '../src/config.ts'
import { Samples } from '../src/demo/samples.ts'
import { LocalStorage } from '../src/storage/local.ts'

export function testApp(
  env: Record<string, string> = {},
  chef: Chef | null = new FakeChef(),
  samples = new Samples([]),
) {
  const dir = mkdtempSync(join(tmpdir(), 'snapchef-test-'))
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }))
  const config = loadConfig(env)
  const storage = new LocalStorage(dir)
  const kitchen =
    chef &&
    new Kitchen({
      chefs: [chef],
      storage,
      dailyLimit: config.AI_DAILY_LIMIT,
      visitorLimit: config.AI_VISITOR_LIMIT,
    })
  return { app: createApp({ config, storage, kitchen, samples }), storage, config, kitchen }
}

export class FakeChef implements Chef {
  readonly id: string = 'fake'
  calls = 0

  async findIngredients(): Promise<Found> {
    this.calls++
    return { ingredients: ['egg', 'spinach'], extras: [], looks: {}, questions: [] }
  }

  async locate(_photo: Buffer, _looks: Record<string, string>): Promise<Boxes> {
    return {}
  }

  async suggestRecipes(ingredients: string[]) {
    this.calls++
    return [
      {
        title: 'Omelette',
        description: 'Quick.',
        minutes: 10,
        uses: ingredients,
        missing: [],
        steps: ['Cook.'],
      },
    ]
  }
}

export function solidImage(width = 1200, height = 800) {
  return sharp({ create: { width, height, channels: 3, background: '#c33' } })
}
