import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { App } from './app'
import { Session } from './session'

const photo = { id: 'p1', imageUrl: '/full.jpg', thumbnailUrl: '/thumb.webp' }
const sample = { ...photo, id: 's1', name: 'Eggs' }
const recipe = {
  title: 'Omelette',
  description: 'Quick.',
  minutes: 10,
  uses: ['egg'],
  missing: ['chives'],
  steps: ['Cook.'],
}
const jpeg = () => new File(['x'], 'a.jpg', { type: 'image/jpeg' })

describe('App', () => {
  let http: HttpTestingController
  let fixture: ComponentFixture<App>
  let session: Session
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? ''

  async function reply(url: string, body: object, status = 200) {
    http.expectOne(url).flush(body, { status, statusText: status === 200 ? 'OK' : 'Error' })
    await new Promise((done) => setTimeout(done))
    await fixture.whenStable()
  }

  async function click(label: string) {
    const buttons = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')]
    const button = buttons.find((b) => b.textContent.trim() === label || b.ariaLabel === label)
    if (!button) throw new Error(`No button called "${label}"`)
    button.click()
    await fixture.whenStable()
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] })
    http = TestBed.inject(HttpTestingController)
    session = TestBed.inject(Session)
    fixture = TestBed.createComponent(App)
    http.expectOne('/api/health').flush({ mode: 'demo' })
    await reply('/api/samples', { samples: [sample] })
  })

  afterEach(() => http.verify())

  it('goes from a sample photo to recipes', async () => {
    expect(text()).toContain('Demo')
    await click('Eggs')
    await reply('/api/photos/s1/ingredients', {
      ingredients: ['egg', 'jam'],
      extras: ['jam'],
      questions: [{ looks: 'red package', options: ['steak', 'ham'] }],
      source: 'saved',
    })
    await reply('/api/photos/s1/boxes', { boxes: { egg: [0, 0, 0.5, 0.5] } })
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('app-crop').length).toBe(1)
    expect(text()).toMatch(/egg\s*Sauces and drinks\s*jam/)
    expect(text()).toContain('red package')
    await click('ham')
    expect(text()).not.toContain('red package')
    expect(session.inUse()).toEqual(['egg', 'jam', 'ham'])
    await click('Cross out jam')
    await click('Cross out ham')
    await click('Find recipes')
    const request = http.expectOne('/api/recipes')
    expect(request.request.body).toEqual({ ingredients: ['egg'], seen: [] })
    request.flush({ recipes: [recipe], source: 'saved' })
    await new Promise((done) => setTimeout(done))
    await fixture.whenStable()
    expect(text()).toContain('Omelette')
    expect(text()).toContain('chives')
    expect(text()).toContain('not from AI')

    session.add('ham')
    expect(session.inUse()).toEqual(['egg', 'ham'])
    session.toggle('ham')

    session.add('Rice, egg')
    await fixture.whenStable()
    expect(session.inUse()).toEqual(['egg', 'rice'])
    expect(text()).toContain('Update recipes')
  })

  it('shows the server message and allows typing when a photo cannot be read', async () => {
    void session.useFile(jpeg())
    await reply('/api/photos', photo)
    await reply(
      '/api/photos/p1/ingredients',
      { error: { code: 'demo_only', message: 'Only samples here.' } },
      503,
    )
    expect(text()).toContain('Only samples here.')
    expect(text()).toContain("Add anything that's missing")
  })

  it('uses text that was typed but not added', async () => {
    session.typeInstead()
    await fixture.whenStable()
    await click('Find recipes')
    expect(text()).toContain('Add at least one ingredient')
    ;(fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('#add')!.value = 'rice'
    await click('Find recipes')
    const request = http.expectOne('/api/recipes')
    expect(request.request.body).toEqual({ ingredients: ['rice'], seen: [] })
    request.flush({ recipes: [], source: 'saved' })
  })

  it('replaces a torn recipe and keeps the spares for later', async () => {
    const named = (title: string) => ({ ...recipe, title })
    session.add('egg')
    void session.cook()
    await reply('/api/recipes', { recipes: [recipe, named('Soup')], source: 'ai' })
    const tearing = session.tear(recipe)
    const request = http.expectOne('/api/recipes')
    expect(request.request.body.seen).toEqual(['Omelette', 'Soup'])
    request.flush({ recipes: [named('Soup'), named('Salad'), named('Stew')], source: 'ai' })
    await tearing
    expect(session.recipes()!.map((r) => r.title)).toEqual(['Salad', 'Soup'])
    await session.tear(session.recipes()![1])
    expect(session.recipes()!.map((r) => r.title)).toEqual(['Salad', 'Stew'])
  })

  it('renames an item and keeps its crop, group and place', async () => {
    void session.useSample(sample)
    await reply('/api/photos/s1/ingredients', {
      ingredients: ['olives', 'egg', 'mustard'],
      extras: ['mustard'],
      questions: [],
      source: 'ai',
    })
    session.toggle('olives')
    // before the crops arrive
    session.rename('olives', ' Ground Beef ')
    await reply('/api/photos/s1/boxes', { boxes: { olives: [0, 0, 1, 1], egg: [0, 0, 0.5, 0.5] } })
    session.rename('mustard', 'ketchup')
    expect(session.inUse()).toEqual(['ground beef', 'egg', 'ketchup'])
    expect(session.boxOf('ground beef')).toEqual([0, 0, 1, 1])
    expect(session.groups()[1].items).toEqual(['ketchup'])
    // an existing name merges and keeps its own crop, an empty one changes nothing
    session.rename('ground beef', 'egg')
    session.rename('egg', ' ')
    expect(session.inUse()).toEqual(['egg', 'ketchup'])
    expect(session.boxOf('egg')).toEqual([0, 0, 0.5, 0.5])
  })

  it('ignores a late reply after starting over', async () => {
    void session.useFile(jpeg())
    const upload = http.expectOne('/api/photos')
    await fixture.whenStable()
    await click('Start over')
    upload.flush(photo)
    await new Promise((done) => setTimeout(done))
    expect(session.photo()).toBeNull()
    expect(text()).toContain('What can you cook with that?')
  })

  it('rejects unsupported and oversized files before uploading', async () => {
    await session.useFile(new File(['x'], 'a.pdf', { type: 'application/pdf' }))
    expect(session.error()).toContain('JPEG')
    await session.useFile(
      new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'a.jpg', { type: 'image/jpeg' }),
    )
    expect(session.error()).toContain('10 MB')
  })
})
