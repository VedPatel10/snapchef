import { Component, input } from '@angular/core'

// ordered dithering in plain CSS: average the photo with a Bayer tile, then crank the contrast
@Component({
  selector: 'app-printed-photo',
  host: { '(pointermove)': 'look($event)' },
  template: `
    <div class="dots"><img [src]="src()" [alt]="alt()" /></div>
    <img class="real" [src]="src()" alt="" />
  `,
  styles: `
    :host {
      display: block;
      position: relative;
      overflow: hidden;
      mix-blend-mode: multiply;
    }
    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .dots {
      height: 100%;
      filter: contrast(60);
    }
    .dots img {
      filter: grayscale(1) brightness(1.35) contrast(1.35);
    }
    .dots::after {
      content: '';
      position: absolute;
      inset: 0;
      opacity: 0.5;
      background: url('/bayer.png') 0 0 / 16px;
      image-rendering: pixelated;
    }
    .real {
      position: absolute;
      inset: 0;
      opacity: 0;
      transition: opacity 0.2s;
      mask: radial-gradient(circle at var(--x, 50%) var(--y, 50%), #000 4.5rem, transparent 4.6rem);
    }
    :host(:hover) .real {
      opacity: 1;
    }
  `,
})
export class PrintedPhoto {
  readonly src = input.required<string>()
  readonly alt = input('')

  protected look(event: PointerEvent): void {
    const el = event.currentTarget as HTMLElement
    const box = el.getBoundingClientRect()
    el.style.setProperty('--x', `${event.clientX - box.x}px`)
    el.style.setProperty('--y', `${event.clientY - box.y}px`)
  }
}
