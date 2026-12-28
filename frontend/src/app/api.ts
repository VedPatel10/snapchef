import { HttpClient, HttpErrorResponse } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { firstValueFrom, Observable } from 'rxjs'

export type Source = 'ai' | 'saved'

export interface Photo {
  id: string
  imageUrl: string
  thumbnailUrl: string
}

export interface Sample extends Photo {
  name: string
}

export interface Question {
  looks: string
  options: string[]
}

export interface Found {
  ingredients: string[]
  extras: string[]
  questions: Question[]
  source: Source
}

export interface Recipe {
  title: string
  description: string
  minutes: number
  uses: string[]
  missing: string[]
  steps: string[]
}

@Injectable({ providedIn: 'root' })
export class Api {
  readonly #http = inject(HttpClient)

  health() {
    return this.#send(this.#http.get<{ mode: 'live' | 'demo' }>('/api/health'))
  }

  samples() {
    return this.#send(this.#http.get<{ samples: Sample[] }>('/api/samples'))
  }

  upload(file: File) {
    const form = new FormData()
    form.append('photo', file)
    return this.#send(this.#http.post<Photo>('/api/photos', form))
  }

  ingredients(photoId: string) {
    return this.#send(this.#http.post<Found>(`/api/photos/${photoId}/ingredients`, null))
  }

  recipes(ingredients: string[]) {
    return this.#send(
      this.#http.post<{ recipes: Recipe[]; source: Source }>('/api/recipes', {
        ingredients,
      }),
    )
  }

  async #send<T>(request: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(request)
    } catch (err) {
      const message = err instanceof HttpErrorResponse && err.error?.error?.message
      throw new Error(
        message || 'SnapChef could not be reached. Check your connection and try again.',
      )
    }
  }
}
