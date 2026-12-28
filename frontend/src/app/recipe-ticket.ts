import { Component, input, output, signal } from '@angular/core'
import { Recipe } from './api'
import { CookMode } from './cook-mode'
import { toLink } from './recipe-link'
import { Swing } from './swing'

@Component({
  selector: 'app-recipe-ticket',
  imports: [CookMode, Swing],
  templateUrl: './recipe-ticket.html',
})
export class RecipeTicket {
  readonly recipe = input.required<Recipe>()
  readonly open = input(false)
  readonly torn = input(false)
  readonly canTear = input(false)
  readonly tear = output()
  protected readonly cooking = signal(false)
  protected readonly note = signal('')

  protected copy(): Promise<void> {
    return this.#copy(asText(this.recipe()), 'Copied')
  }

  protected async share(): Promise<void> {
    const url = await toLink(this.recipe())
    if (!navigator.share) return this.#copy(url, 'Link copied')
    // rejects when the share menu is closed, which is fine
    await navigator.share({ title: this.recipe().title, url }).catch(() => {})
  }

  async #copy(text: string, done: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text)
      this.note.set(done)
    } catch {
      // also happens on http pages, where browsers turn copying off
      this.note.set("Your browser won't allow copying here")
    }
  }
}

function asText({ title, minutes, uses, missing, steps }: Recipe): string {
  const items = [...uses, ...missing].map((item) => `- ${item}`)
  const numbered = steps.map((step, i) => `${i + 1}. ${step}`)
  return [title, `${minutes} minutes`, '', ...items, '', ...numbered].join('\n')
}
