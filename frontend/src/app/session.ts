import { computed, inject, Injectable, signal } from '@angular/core'
import { count } from './counter'
import { Api, Box, Photo, Question, Recipe, Sample, Source } from './api'

const TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_BYTES = 10 * 1024 * 1024
const MAX_INGREDIENTS = 40
const SLOW_START_MS = 2500
const TEAR_MS = 600

const toNames = (text: string) =>
  text
    .split(',')
    .map((n) => n.trim().toLowerCase().slice(0, 60))
    .filter(Boolean)

type Busy = 'uploading' | 'reading' | 'cooking' | null

@Injectable({ providedIn: 'root' })
export class Session {
  readonly #api = inject(Api)
  // bumped on reset so late replies get ignored
  #run = 0

  readonly server = signal<'connecting' | 'waking' | 'live' | 'demo' | 'offline'>('connecting')
  readonly samples = signal<Sample[]>([])
  readonly photo = signal<Photo | null>(null)
  readonly ingredients = signal<string[]>([])
  readonly #extras = signal<string[]>([])
  readonly questions = signal<Question[]>([])
  readonly boxes = signal<Record<string, Box>>({})
  readonly renaming = signal<string | null>(null)
  // new name to the name the photo reader used, which the crops are stored under
  readonly #foundAs = signal<Record<string, string>>({})
  readonly cutting = signal(false)
  readonly crossedOut = signal<string[]>([])
  readonly recipes = signal<Recipe[] | null>(null)
  readonly recipesSource = signal<Source>('ai')
  readonly busy = signal<Busy>(null)
  readonly error = signal<string | null>(null)
  readonly editing = signal(false)
  readonly #cookedWith = signal<string[]>([])
  // the ticket that was torn off and is being replaced
  readonly torn = signal<Recipe | null>(null)
  readonly tearNote = signal('')
  // a recipe opened from a link
  readonly shared = signal<Recipe | null>(null)
  #spares: Recipe[] = []
  #seen: string[] = []

  readonly groups = computed(() => {
    const extras = this.ingredients().filter((i) => this.#extras().includes(i))
    const main = this.ingredients().filter((i) => !extras.includes(i))
    return [
      { title: '', items: main },
      { title: 'Sauces and drinks', items: extras },
    ].filter((g) => g.items.length)
  })
  readonly inUse = computed(() => this.ingredients().filter((i) => !this.crossedOut().includes(i)))
  readonly stale = computed(
    () => this.recipes() !== null && this.#cookedWith().join() !== this.inUse().join(),
  )

  async connect(): Promise<void> {
    this.server.set('connecting')
    const slow = setTimeout(() => this.server.set('waking'), SLOW_START_MS)
    try {
      const [{ mode }, { samples }] = await Promise.all([this.#api.health(), this.#api.samples()])
      this.samples.set(samples)
      this.server.set(mode)
      void count('visitors', true)
    } catch {
      this.server.set('offline')
    } finally {
      clearTimeout(slow)
    }
  }

  async useFile(file: File): Promise<void> {
    if (!TYPES.includes(file.type)) return this.error.set('Choose a JPEG, PNG or WebP photo.')
    if (file.size > MAX_BYTES) return this.error.set('Photos can be up to 10 MB.')
    this.reset()

    const photo = await this.#step('uploading', () => this.#api.upload(file))
    if (!photo) return
    void count('photos')
    await this.#read(photo)
  }

  async useSample(sample: Sample): Promise<void> {
    this.reset()
    await this.#read(sample)
  }

  async #read(photo: Photo): Promise<void> {
    this.photo.set(photo)
    const found = await this.#step('reading', () => this.#api.ingredients(photo.id))
    if (!found) return
    this.ingredients.set(found.ingredients)
    this.#extras.set(found.extras)
    this.questions.set(found.questions)
    this.editing.set(true)
    void this.#loadBoxes(photo.id)
    if (!found.ingredients.length && !found.questions.length)
      this.error.set(
        'No food was found in this photo. Add ingredients below, or try another photo.',
      )
  }

  async #loadBoxes(photoId: string): Promise<void> {
    const run = this.#run
    this.cutting.set(true)
    // the list works without crops
    const found = await this.#api.boxes(photoId).catch(() => null)
    if (run !== this.#run) return
    this.cutting.set(false)
    if (found) this.boxes.set(found.boxes)
  }

  add(text: string): void {
    const names = toNames(text)
    this.ingredients.update((list) => [...new Set([...list, ...names])].slice(0, MAX_INGREDIENTS))
    this.crossedOut.update((list) => list.filter((i) => !names.includes(i)))
    this.error.set(null)
  }

  rename(old: string, text: string): void {
    this.renaming.set(null)
    const names = toNames(text)
    if (!names.length || names.join() === old) return
    const list = this.ingredients()
    const added = names.filter((n) => !list.includes(n))
    const swap = (items: string[]) => [...new Set(items.flatMap((i) => (i === old ? names : [i])))]
    this.ingredients.set(swap(list).slice(0, MAX_INGREDIENTS))
    if (this.#extras().includes(old)) this.#extras.update((extras) => swap(extras))
    this.crossedOut.update((out) => out.filter((i) => i !== old && !names.includes(i)))
    const origin = this.#foundAs()[old] ?? old
    this.#foundAs.update((all) => ({
      ...all,
      ...Object.fromEntries(added.map((n) => [n, origin])),
    }))
  }

  boxOf(name: string): Box | undefined {
    return this.boxes()[this.#foundAs()[name] ?? name]
  }

  // no food means none of the options fit
  answer(question: Question, food?: string): void {
    this.questions.update((list) => list.filter((q) => q !== question))
    if (food) this.add(food)
  }

  toggle(name: string): void {
    this.crossedOut.update((list) =>
      list.includes(name) ? list.filter((i) => i !== name) : [...list, name],
    )
  }

  typeInstead(): void {
    this.reset()
    this.editing.set(true)
  }

  async cook(): Promise<void> {
    const ingredients = this.inUse()
    if (this.busy() || this.torn()) return
    if (!ingredients.length) return this.error.set('Add at least one ingredient first.')
    const result = await this.#step('cooking', () => this.#api.recipes(ingredients))
    if (!result) return
    this.recipesSource.set(result.source)
    this.recipes.set(result.recipes)
    this.#cookedWith.set(ingredients)
    this.#spares = []
    this.#seen = result.recipes.map((r) => r.title)
    this.tearNote.set('')
    if (!result.recipes.length) return
    void count('recipes')
    void count('cooks', true)
  }

  // one AI request brings three new recipes, the extra ones wait for the next tear
  async tear(recipe: Recipe): Promise<void> {
    if (this.torn() || this.busy()) return
    const run = this.#run
    this.torn.set(recipe)
    this.tearNote.set('Printing another recipe...')
    const falling = new Promise((done) => setTimeout(done, TEAR_MS))
    let note = ''
    try {
      if (!this.#spares.length) {
        const more = await this.#api.recipes(this.#cookedWith(), this.#seen.slice(-30))
        if (run !== this.#run) return
        this.#spares = more.recipes.filter((r) => !this.#seen.includes(r.title))
        // keep the AI warning when saved recipes get mixed in
        if (more.source === 'ai') this.recipesSource.set('ai')
      }
      const next = this.#spares.shift()
      if (next) {
        await falling
        if (run !== this.#run) return
        this.#seen.push(next.title)
        this.recipes.update((list) => list?.map((r) => (r === recipe ? next : r)) ?? null)
      } else {
        note = 'No more recipes for this order. Add an ingredient to get new ones.'
      }
    } catch (err) {
      note = (err as Error).message
    }
    if (run !== this.#run) return
    this.torn.set(null)
    this.tearNote.set(note)
  }

  open(recipe: Recipe): void {
    this.reset()
    this.shared.set(recipe)
  }

  reset(): void {
    this.#run++
    this.photo.set(null)
    this.ingredients.set([])
    this.#extras.set([])
    this.questions.set([])
    this.crossedOut.set([])
    this.boxes.set({})
    this.cutting.set(false)
    this.renaming.set(null)
    this.#foundAs.set({})
    this.recipes.set(null)
    this.torn.set(null)
    this.tearNote.set('')
    this.shared.set(null)
    this.busy.set(null)
    this.error.set(null)
    this.editing.set(false)
  }

  // null if it failed or the user moved on
  async #step<T>(busy: Busy, work: () => Promise<T>): Promise<T | null> {
    const run = this.#run
    this.busy.set(busy)
    this.error.set(null)
    try {
      const value = await work()
      return run === this.#run ? value : null
    } catch (err) {
      if (run === this.#run) {
        this.error.set((err as Error).message)
        if (busy === 'reading') this.editing.set(true)
      }
      return null
    } finally {
      if (run === this.#run) this.busy.set(null)
    }
  }
}
