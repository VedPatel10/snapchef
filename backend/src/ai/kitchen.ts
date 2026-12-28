import { createHash } from 'node:crypto'
import { HttpError } from '../errors.ts'
import type { Storage } from '../storage/types.ts'
import type { Chef, Found, Recipe } from './types.ts'

export interface KitchenOptions {
  // tried in order until one answers
  chefs: Chef[]
  storage: Storage
  // per chef
  dailyLimit: number
  visitorLimit: number
  now?: () => Date
}

// caching, request sharing, daily caps and backups around the chefs
export class Kitchen {
  readonly #chefs: Chef[]
  readonly #storage: Storage
  readonly #dailyLimit: number
  readonly #visitorLimit: number
  readonly #now: () => Date
  readonly #inFlight = new Map<string, Promise<unknown>>()
  #usageQueue: Promise<unknown> = Promise.resolve()
  #visitors = { day: '', calls: new Map<string, number>() }

  constructor({
    chefs,
    storage,
    dailyLimit,
    visitorLimit,
    now = () => new Date(),
  }: KitchenOptions) {
    this.#chefs = chefs
    this.#storage = storage
    this.#dailyLimit = dailyLimit
    this.#visitorLimit = visitorLimit
    this.#now = now
  }

  findIngredients(photoId: string, photo: Buffer, visitor: string): Promise<Found> {
    return this.#ask(`ingredients/${photoId}`, visitor, (chef) => chef.findIngredients(photo))
  }

  suggestRecipes(ingredients: string[], visitor: string): Promise<Recipe[]> {
    // sort so order does not matter for the cache
    const sorted = [...new Set(ingredients)].sort()
    const hash = createHash('sha256').update(JSON.stringify(sorted)).digest('hex')
    return this.#ask(`recipes/${hash}`, visitor, (chef) => chef.suggestRecipes(sorted))
  }

  #ask<T>(task: string, visitor: string, call: (chef: Chef) => Promise<T>): Promise<T> {
    const running = this.#inFlight.get(task)
    if (running) return running as Promise<T>

    const cacheKey = (chef: Chef) => `cache/${chef.id}/${task}.json`
    const work = (async () => {
      for (const chef of this.#chefs) {
        const hit = await this.#storage.get(cacheKey(chef))
        if (hit) return JSON.parse(hit.toString()) as T
      }
      this.#countVisitor(visitor)

      let failure: unknown
      for (const chef of this.#chefs) {
        try {
          await this.#countCall(chef)
          const value = await call(chef)
          await this.#storage.put(
            cacheKey(chef),
            Buffer.from(JSON.stringify(value)),
            'application/json',
          )
          return value
        } catch (err) {
          if (!(err instanceof HttpError)) throw err
          failure = err
        }
      }
      throw failure
    })().finally(() => this.#inFlight.delete(task))

    this.#inFlight.set(task, work)
    return work
  }

  #today(): string {
    return this.#now().toISOString().slice(0, 10)
  }

  #countVisitor(visitor: string): void {
    const day = this.#today()
    if (this.#visitors.day !== day) this.#visitors = { day, calls: new Map() }
    const calls = this.#visitors.calls.get(visitor) ?? 0
    if (calls >= this.#visitorLimit) {
      throw new HttpError(
        429,
        'daily_limit',
        'You have used your AI tries for today. Try a sample photo.',
      )
    }
    this.#visitors.calls.set(visitor, calls + 1)
  }

  // stored so restarts do not reset it, only exact with one server
  #countCall(chef: Chef): Promise<void> {
    const run = this.#usageQueue.then(async () => {
      const key = `usage/${this.#today()}/${chef.id}.json`
      const saved = await this.#storage.get(key)
      const calls: number = saved ? JSON.parse(saved.toString()).calls : 0
      if (calls >= (chef.dailyLimit ?? this.#dailyLimit)) {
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
    })
    this.#usageQueue = run.catch(() => {})
    return run
  }
}
