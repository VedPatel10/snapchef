import { computed, inject, Injectable, signal } from '@angular/core';
import { Api, Photo, Recipe, Sample, Source } from './api';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_INGREDIENTS = 40;
const SLOW_START_MS = 2500;

type Busy = 'uploading' | 'reading' | 'cooking' | null;

/** Everything the page shows, from the chosen photo to the recipes. */
@Injectable({ providedIn: 'root' })
export class Session {
  readonly #api = inject(Api);
  /** Goes up whenever the user starts over, so late replies for an old photo are ignored. */
  #run = 0;

  readonly server = signal<'connecting' | 'waking' | 'live' | 'demo' | 'offline'>('connecting');
  readonly samples = signal<Sample[]>([]);
  readonly photo = signal<Photo | null>(null);
  readonly ingredients = signal<string[]>([]);
  readonly recipes = signal<Recipe[] | null>(null);
  readonly recipesSource = signal<Source>('ai');
  readonly busy = signal<Busy>(null);
  readonly error = signal<string | null>(null);
  readonly editing = signal(false);
  readonly #cookedWith = signal('');

  /** True when the list changed after the recipes were made. */
  readonly stale = computed(() => this.recipes() !== null && this.#cookedWith() !== this.ingredients().join());

  async connect(): Promise<void> {
    this.server.set('connecting');
    const slow = setTimeout(() => this.server.set('waking'), SLOW_START_MS);
    try {
      const [{ mode }, { samples }] = await Promise.all([this.#api.health(), this.#api.samples()]);
      this.samples.set(samples);
      this.server.set(mode);
    } catch {
      this.server.set('offline');
    } finally {
      clearTimeout(slow);
    }
  }

  async useFile(file: File): Promise<void> {
    this.reset();
    if (!TYPES.includes(file.type)) return this.error.set('Choose a JPEG, PNG or WebP photo.');
    if (file.size > MAX_BYTES) return this.error.set('Photos can be up to 10 MB.');

    const photo = await this.#step('uploading', () => this.#api.upload(file));
    if (photo) await this.#read(photo);
  }

  async useSample(sample: Sample): Promise<void> {
    this.reset();
    await this.#read(sample);
  }

  async #read(photo: Photo): Promise<void> {
    this.photo.set(photo);
    const found = await this.#step('reading', () => this.#api.ingredients(photo.id));
    if (!found) return;
    this.ingredients.set(found.ingredients);
    this.editing.set(true);
    if (!found.ingredients.length) this.error.set('No food was found in this photo. Add ingredients below, or try another photo.');
  }

  /** Adds one or more names separated by commas. */
  add(text: string): void {
    const names = text.split(',').map((n) => n.trim().toLowerCase().slice(0, 60)).filter(Boolean);
    this.ingredients.update((list) => [...new Set([...list, ...names])].slice(0, MAX_INGREDIENTS));
    this.error.set(null);
  }

  remove(name: string): void {
    this.ingredients.update((list) => list.filter((i) => i !== name));
  }

  typeInstead(): void {
    this.reset();
    this.editing.set(true);
  }

  async cook(): Promise<void> {
    const ingredients = this.ingredients();
    if (!ingredients.length || this.busy()) return;
    const result = await this.#step('cooking', () => this.#api.recipes(ingredients));
    if (!result) return;
    this.recipesSource.set(result.source);
    this.recipes.set(result.recipes);
    this.#cookedWith.set(ingredients.join());
  }

  reset(): void {
    this.#run++;
    this.photo.set(null);
    this.ingredients.set([]);
    this.recipes.set(null);
    this.busy.set(null);
    this.error.set(null);
    this.editing.set(false);
  }

  /** Runs one request. Returns null if it failed, or if the user has moved on. */
  async #step<T>(busy: Busy, work: () => Promise<T>): Promise<T | null> {
    const run = this.#run;
    this.busy.set(busy);
    this.error.set(null);
    try {
      const value = await work();
      return run === this.#run ? value : null;
    } catch (err) {
      if (run === this.#run) {
        this.error.set((err as Error).message);
        // The user can still type ingredients in by hand.
        if (busy === 'reading') this.editing.set(true);
      }
      return null;
    } finally {
      if (run === this.#run) this.busy.set(null);
    }
  }
}
