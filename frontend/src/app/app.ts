import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
  viewChild,
  ViewEncapsulation,
} from '@angular/core'
import { Crop } from './crop'
import { PrintedPhoto } from './printed-photo'
import { fromLink } from './recipe-link'
import { RecipeTicket } from './recipe-ticket'
import { Session } from './session'
import { Swing } from './swing'
import { Waiting } from './waiting'

@Component({
  selector: 'app-root',
  imports: [Crop, PrintedPhoto, RecipeTicket, Swing, Waiting],
  templateUrl: './app.html',
  styleUrl: './app.css',
  // the tickets inside other components use these styles too
  encapsulation: ViewEncapsulation.None,
  host: {
    '(document:dragover)': 'dragOver($event)',
    '(document:dragleave)': 'dragLeave($event)',
    '(window:hashchange)': 'openShared()',
    '(document:drop)': 'drop($event)',
  },
})
export class App {
  protected readonly session = inject(Session)
  // phones start with only the recipe names
  protected readonly phone = window.matchMedia?.('(max-width: 40rem)').matches ?? false
  protected readonly dragging = signal(false)
  protected readonly started = computed(
    () => this.session.editing() || this.session.photo() !== null || this.session.busy() !== null,
  )

  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput')

  constructor() {
    effect(() => {
      const input = this.nameInput()?.nativeElement
      input?.focus()
      input?.select()
    })
    void this.session.connect()
    void this.openShared()
  }

  protected async openShared(): Promise<void> {
    const recipe = await fromLink(location.hash)
    if (recipe) this.session.open(recipe)
  }

  protected leaveShared(): void {
    history.replaceState(null, '', location.pathname)
    this.session.reset()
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

  protected rename(event: Event, old: string, input: HTMLInputElement): void {
    event.preventDefault()
    this.session.rename(old, input.value)
    this.focusPencil(input.value.split(',')[0].trim().toLowerCase() || old)
  }

  protected renameOnBlur(old: string, input: HTMLInputElement): void {
    // removing the input also blurs it, by then renaming has ended
    if (this.session.renaming() === old) this.session.rename(old, input.value)
  }

  protected stopRenaming(name: string): void {
    this.session.renaming.set(null)
    this.focusPencil(name)
  }

  private show(selector: string): void {
    setTimeout(() => document.querySelector(selector)?.scrollIntoView?.())
  }

  // keyboard users keep their place in the list
  private focusPencil(name: string): void {
    setTimeout(() =>
      document.querySelector<HTMLElement>(`[aria-label="Rename ${CSS.escape(name)}"]`)?.focus(),
    )
  }

  protected async cook(input: HTMLInputElement): Promise<void> {
    this.session.add(input.value) // in case they typed but did not press Add
    input.value = ''
    const cooking = this.session.cook()
    // the recipes can be far away from the button
    this.show('.made')
    await cooking
    if (this.session.error()) this.show('.order [role=alert]')
  }
}
