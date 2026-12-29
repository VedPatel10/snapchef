import { Component, computed, DestroyRef, inject, input, signal } from '@angular/core'

// says what is happening and for how long, so nobody thinks it is stuck
@Component({
  selector: 'app-waiting',
  template: `
    <span role="status">{{ slow() ? 'Slower than usual, still working...' : text() + '...' }}</span>
    <div class="bar" [class.slow]="slow()" [style.--time.s]="usual() || 5"></div>
    <span aria-hidden="true">
      {{ seconds() }}s{{ usual() && !slow() ? ', usually about ' + usual() + 's' : '' }}
    </span>
  `,
  styles: `
    :host {
      display: grid;
      gap: 0.3rem;
      margin: 0.5rem 0 1rem;
    }
    .bar {
      height: 0.9rem;
      background: repeating-linear-gradient(90deg, var(--ink) 0 0.6rem, #0000 0.6rem 0.9rem);
      animation: fill var(--time) steps(24) both;
    }
    .slow {
      animation: blink 1.2s steps(2) infinite;
    }
    @media (prefers-reduced-motion: reduce) {
      .bar {
        animation: none;
      }
    }
    @keyframes fill {
      from {
        clip-path: inset(0 100% 0 0);
      }
      to {
        clip-path: inset(0 8% 0 0);
      }
    }
    @keyframes blink {
      50% {
        opacity: 0.4;
      }
    }
  `,
})
export class Waiting {
  readonly text = input.required<string>()
  readonly usual = input(0)
  protected readonly seconds = signal(0)
  protected readonly slow = computed(() => this.usual() > 0 && this.seconds() > this.usual() * 1.5)

  constructor() {
    const start = Date.now()
    const tick = setInterval(() => this.seconds.set(Math.floor((Date.now() - start) / 1000)), 1000)
    inject(DestroyRef).onDestroy(() => clearInterval(tick))
  }
}
