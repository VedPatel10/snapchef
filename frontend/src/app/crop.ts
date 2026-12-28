import { Component, computed, input, signal } from '@angular/core'
import { Box } from './api'

const MARGIN = 1.15
const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))

// a square window onto one part of the photo
@Component({
  selector: 'app-crop',
  template: `<img [src]="src()" alt="" [style]="place()" (load)="loaded($event)" />`,
  styles: `
    :host {
      display: inline-block;
      position: relative;
      overflow: hidden;
      flex: none;
      background: #16181a22;
    }
    img {
      position: absolute;
      max-width: none;
    }
  `,
})
export class Crop {
  readonly src = input.required<string>()
  readonly box = input.required<Box>()
  readonly #size = signal<[number, number] | null>(null)

  protected readonly place = computed(() => {
    const size = this.#size()
    if (!size) return { visibility: 'hidden' }
    const [width, height] = size
    const [left, top, right, bottom] = this.box()
    const side = Math.max((right - left) * width, (bottom - top) * height) * MARGIN
    // slide the window back inside the photo when it hangs over an edge
    const start = (middle: number, length: number) =>
      side > length ? middle - side / 2 : clamp(middle - side / 2, 0, length - side)
    const percent = (pixels: number) => `${(100 * pixels) / side}%`
    return {
      width: percent(width),
      height: percent(height),
      left: percent(-start(((left + right) / 2) * width, width)),
      top: percent(-start(((top + bottom) / 2) * height, height)),
    }
  })

  protected loaded(event: Event): void {
    const { naturalWidth, naturalHeight } = event.target as HTMLImageElement
    this.#size.set([naturalWidth, naturalHeight])
  }
}
