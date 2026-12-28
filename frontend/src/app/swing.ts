import { Directive, ElementRef, inject } from '@angular/core'

// tickets sway a little when the pointer brushes past
@Directive({ selector: '[appSwing]', host: { '(pointermove)': 'push($event)' } })
export class Swing {
  readonly #style = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement.style
  readonly #still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  #angle = 0
  #speed = 0
  #moving = false

  push({ movementX }: PointerEvent): void {
    if (this.#still) return
    this.#speed -= Math.max(-12, Math.min(12, movementX)) * 0.0012
    if (!this.#moving) this.#tick()
  }

  #tick = (): void => {
    this.#speed = (this.#speed - this.#angle * 0.02) * 0.95
    this.#angle += this.#speed
    this.#moving = Math.abs(this.#speed) + Math.abs(this.#angle) > 0.01
    this.#style.rotate = this.#moving ? `${this.#angle}deg` : ''
    if (this.#moving) requestAnimationFrame(this.#tick)
  }
}
