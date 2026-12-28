import { Component, input } from '@angular/core'
import { Recipe } from './api'

@Component({
  selector: 'app-recipe-card',
  template: `
    <header>
      <h3>{{ recipe().title }}</h3>
      <span class="time">{{ recipe().minutes }} min</span>
    </header>
    <p>{{ recipe().description }}</p>
    <dl>
      <dt>You have</dt>
      <dd>{{ recipe().uses.join(', ') }}</dd>
      <dt>You need</dt>
      <dd [class.nothing]="!recipe().missing.length">
        {{ recipe().missing.join(', ') || 'Nothing else' }}
      </dd>
    </dl>
    <details>
      <summary>Show the steps</summary>
      <ol>
        @for (step of recipe().steps; track $index) {
          <li>{{ step }}</li>
        }
      </ol>
    </details>
  `,
  styles: `
    :host {
      display: block;
      background: var(--surface);
      border-radius: 14px;
      padding: 1.4rem 1.5rem 1.2rem;
    }
    header {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 1rem;
    }
    h3 {
      font-size: 1.3rem;
      line-height: 1.2;
    }
    .time {
      white-space: nowrap;
      font-weight: 600;
    }
    p {
      margin-top: 0.4rem;
      color: var(--muted);
    }
    dl {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 0.3rem 0.9rem;
      margin: 1rem 0;
    }
    dt {
      color: var(--muted);
    }
    dd {
      margin: 0;
      font-weight: 550;
    }
    .nothing {
      color: var(--leaf);
    }
    summary {
      cursor: pointer;
      font-weight: 600;
      padding: 0.4rem 0;
    }
    ol {
      margin: 0.4rem 0 0.4rem;
      padding-left: 1.3rem;
    }
    li {
      padding: 0.25rem 0;
    }
  `,
})
export class RecipeCard {
  readonly recipe = input.required<Recipe>()
}
