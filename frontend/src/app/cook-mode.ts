import {
  afterNextRender,
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core'
import { Recipe } from './api'
import { clock, timesIn } from './timers'

interface Timer {
  label: string
  endsAt: number
  rang: boolean
}

@Component({
  selector: 'app-cook-mode',
  host: {
    '(document:visibilitychange)': 'stayAwake()',
    '(document:keydown.arrowright)': 'go(1)',
    '(document:keydown.arrowleft)': 'go(-1)',
  },
  template: `
    <dialog #dialog [attr.aria-label]="'Cooking ' + recipe().title" (close)="closed.emit()">
      <header>
        <span>{{ recipe().title }}</span>
        <button class="link" type="button" (click)="dialog.close()">Stop cooking</button>
      </header>
      <ol class="steps">
        @for (line of lines(); track $index) {
          <li>
            <button
              #line
              type="button"
              [attr.aria-current]="at() === $index ? 'step' : null"
              (click)="at.set($index)"
            >
              @if ($index) {
                <span>{{ $index }}.</span>
              }
              <span>{{ line }}</span>
            </button>
          </li>
        }
      </ol>
      <div class="timers">
        @for (time of times(); track $index) {
          <button type="button" (click)="start(time)">Start {{ time.label }} timer</button>
        }
        @for (timer of timers(); track timer) {
          <button
            type="button"
            class="running"
            [class.rang]="timer.rang"
            title="Stop this timer"
            (click)="stop(timer)"
          >
            {{ timer.rang ? timer.label + ' is up' : left(timer) }}
          </button>
        }
      </div>
      <footer>
        <button class="link" type="button" [disabled]="at() === 0" (click)="go(-1)">Back</button>
        <span role="status">{{ at() ? at() + ' of ' + recipe().steps.length : '' }}</span>
        @if (at() < recipe().steps.length) {
          <button class="tape big" type="button" (click)="go(1)">Next</button>
        } @else {
          <button class="tape big" type="button" (click)="dialog.close()">Eat</button>
        }
      </footer>
    </dialog>
  `,
  styleUrl: './cook-mode.css',
})
export class CookMode {
  readonly recipe = input.required<Recipe>()
  readonly closed = output()
  protected readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog')
  protected readonly at = signal(0)
  protected readonly step = computed(() => this.recipe().steps[this.at() - 1] ?? '')
  protected readonly times = computed(() => timesIn(this.step()))
  protected readonly lines = computed(() => {
    const { uses, missing, steps } = this.recipe()
    return [`Get these out: ${[...uses, ...missing].join(', ')}.`, ...steps]
  })
  protected readonly buttons = viewChildren<ElementRef<HTMLElement>>('line')
  protected readonly timers = signal<Timer[]>([])
  readonly #now = signal(Date.now())
  #audio: AudioContext | null = null
  #lock: WakeLockSentinel | null = null
  #gone = false

  constructor() {
    afterNextRender(() => {
      this.dialog().nativeElement.showModal()
      void this.stayAwake()
    })
    afterRenderEffect(() =>
      this.buttons()[this.at()]?.nativeElement.scrollIntoView({ block: 'center' }),
    )
    const tick = setInterval(() => this.#tick(), 250)
    inject(DestroyRef).onDestroy(() => {
      this.#gone = true
      clearInterval(tick)
      void this.#audio?.close()
      void this.#lock?.release()
    })
  }

  // browsers drop the lock when the tab is hidden, so this also runs when it comes back
  protected async stayAwake(): Promise<void> {
    if (document.visibilityState !== 'visible') return
    // not supported or battery saver, the recipe still works
    this.#lock = (await navigator.wakeLock?.request('screen').catch(() => null)) ?? null
    if (this.#gone) void this.#lock?.release()
  }

  protected go(by: number): void {
    this.at.update((at) => Math.min(this.recipe().steps.length, Math.max(0, at + by)))
  }

  protected start({ label, seconds }: { label: string; seconds: number }): void {
    // sound is only allowed after a tap
    this.#audio ??= new AudioContext()
    this.#now.set(Date.now())
    const timer = { label, endsAt: Date.now() + seconds * 1000, rang: false }
    this.timers.update((list) => [...list, timer])
  }

  protected stop(timer: Timer): void {
    this.timers.update((list) => list.filter((t) => t !== timer))
  }

  protected left(timer: Timer): string {
    return clock((timer.endsAt - this.#now()) / 1000)
  }

  #tick(): void {
    if (!this.timers().some((t) => !t.rang)) return
    const now = Date.now()
    this.#now.set(now)
    if (!this.timers().some((t) => !t.rang && t.endsAt <= now)) return
    this.timers.update((list) =>
      list.map((t) => (!t.rang && t.endsAt <= now ? { ...t, rang: true } : t)),
    )
    this.#ring()
  }

  #ring(): void {
    navigator.vibrate?.([300, 150, 300, 150, 300])
    const audio = this.#audio
    if (!audio) return
    for (const delay of [0, 0.35, 0.7, 1.05]) {
      const sound = audio.createOscillator()
      const volume = audio.createGain()
      const at = audio.currentTime + delay
      sound.frequency.value = 1760
      volume.gain.setValueAtTime(0.3, at)
      volume.gain.exponentialRampToValueAtTime(0.001, at + 0.3)
      sound.connect(volume).connect(audio.destination)
      sound.start(at)
      sound.stop(at + 0.3)
    }
  }
}
