import { Component, computed, inject, signal } from '@angular/core'
import { Recipe } from './api'
import { PrintedPhoto } from './printed-photo'
import { Session } from './session'
import { Swing } from './swing'

@Component({
  selector: 'app-root',
  imports: [PrintedPhoto, Swing],
  templateUrl: './app.html',
  styleUrl: './app.css',
  host: {
    '(document:dragover)': 'dragOver($event)',
    '(document:dragleave)': 'dragLeave($event)',
    '(document:drop)': 'drop($event)',
  },
})
export class App {
  protected readonly session = inject(Session)
  // phones start with only the recipe names
  protected readonly phone = window.matchMedia?.('(max-width: 40rem)').matches ?? false
  protected readonly canCopy = !!navigator.clipboard
  protected readonly canShare = !!navigator.share
  protected readonly copied = signal<Recipe | null>(null)
  protected readonly dragging = signal(false)
  protected readonly started = computed(
    () => this.session.editing() || this.session.photo() !== null || this.session.busy() !== null,
  )

  constructor() {
    void this.session.connect()
  }

  protected async copy(recipe: Recipe): Promise<void> {
    try {
      await navigator.clipboard.writeText(asText(recipe))
      this.copied.set(recipe)
    } catch {
      this.session.error.set('Your browser blocked copying.')
    }
  }

  protected share(recipe: Recipe): void {
    // rejects when the share menu is closed, which is fine
    navigator.share({ title: recipe.title, text: asText(recipe) }).catch(() => {})
  }

  protected pick(event: Event): void {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = '' // so the same file can be picked again
    if (file) void this.session.useFile(file)
  }

  protected drop(event: DragEvent): void {
    this.dragging.set(false)
    const file = event.dataTransfer?.files[0]
    if (!file) return
    event.preventDefault()
    void this.session.useFile(file)
  }

  protected dragOver(event: DragEvent): void {
    // leave dragged text alone, it can go in the text box
    if (!event.dataTransfer?.types.includes('Files')) return
    event.preventDefault()
    this.dragging.set(true)
  }

  protected dragLeave(event: DragEvent): void {
    // null means the pointer left the window
    if (!event.relatedTarget) this.dragging.set(false)
  }

  protected add(event: Event, input: HTMLInputElement): void {
    event.preventDefault()
    this.session.add(input.value)
    input.value = ''
  }

  protected cook(input: HTMLInputElement): void {
    this.session.add(input.value) // in case they typed but did not press Add
    input.value = ''
    void this.session.cook()
  }
}

function asText({ title, minutes, uses, missing, steps }: Recipe): string {
  const items = [...uses, ...missing].map((item) => `- ${item}`)
  const numbered = steps.map((step, i) => `${i + 1}. ${step}`)
  return [title, `${minutes} minutes`, '', ...items, '', ...numbered].join('\n')
}
