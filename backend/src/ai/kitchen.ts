import { createHash } from 'node:crypto'
import { HttpError } from '../errors.ts'
import type { Storage } from '../storage/types.ts'
import type { Chef, Recipe } from './types.ts'

export interface KitchenOptions {
  chef: Chef
  storage: Storage
  dailyLimit: number
  visitorLimit: number
  now?: () => Date
}

// caching, request sharing and a daily cap around a Chef
export class Kitchen {
  readonly #chef: Chef
  readonly #storage: Storage
  readonly #dailyLimit: number
  readonly #visitorLimit: number
  readonly #now: () => Date
  readonly #inFlight = new Map<string, Promise<unknown>>()
  #usageQueue: Promise<unknown> = Promise.resolve()
  #visitors = { day: '', calls: new Map<string, number>() }

  constructor({ chef, storage, dailyLimit, visitorLimit, now = () => new Date() }: KitchenOptions) {
    this.#chef = chef
    this.#storage = storage
    this.#dailyLimit = dailyLimit
    this.#visitorLimit = visitorLimit
    this.#now = now
  }

  findIngredients(photoId: string, photo: Buffer, visitor: string): Promise<string[]> {
    return this.#cached(`cache/${this.#chef.id}/ingredients/${photoId}.json`, visitor, () =>
      this.#chef.findIngredients(photo),
    )
  }

  suggestRecipes(ingredients: string[], visitor: string): Promise<Recipe[]> {
    // sort so order does not matter for the cache
    const sorted = [...new Set(ingredients)].sort()
    const hash = createHash('sha256').update(JSON.stringify(sorted)).digest('hex')
    return this.#cached(`cache/${this.#chef.id}/recipes/${hash}.json`, visitor, () =>
      this.#chef.suggestRecipes(sorted),
    )
  }

  #cached<T>(key: string, visitor: string, compute: () => Promise<T>): Promise<T> {
    const running = this.#inFlight.get(key)
    if (running) return running as Promise<T>

    const work = (async () => {
      const hit = await this.#storage.get(key)
      if (hit) return JSON.parse(hit.toString()) as T
      await this.#countCall(visitor)
      const value = await compute()
      await this.#storage.put(key, Buffer.from(JSON.stringify(value)), 'application/json')
      return value
    })().finally(() => this.#inFlight.delete(key))

    this.#inFlight.set(key, work)
    return work
  }

  // stored so restarts do not reset it, only exact with one server
  #countCall(visitor: string): Promise<void> {
    const run = this.#usageQueue.then(async () => {
      const day = this.#now().toISOString().slice(0, 10)
      if (this.#visitors.day !== day) this.#visitors = { day, calls: new Map() }
      const mine = this.#visitors.calls.get(visitor) ?? 0
      if (mine >= this.#visitorLimit) {
        throw new HttpError(
          429,
          'daily_limit',
          'You have used your AI tries for today. Try a sample photo.',
        )
      }

      const key = `usage/${day}.json`
      const saved = await this.#storage.get(key)
      const calls: number = saved ? JSON.parse(saved.toString()).calls : 0
      if (calls >= this.#dailyLimit) {
        throw new HttpError(
          429,
          'daily_limit',
          "Today's free AI limit is used up. Try a sample photo, or come back tomorrow.",
        )
      }
      await this.#storage.put(
        key,
        Buffer.from(JSON.stringify({ calls: calls + 1 })),
        'application/json',
      )
      this.#visitors.calls.set(visitor, mine + 1)
    })
    this.#usageQueue = run.catch(() => {})
    return run
  }
}
