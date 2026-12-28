import { Recipe } from './api'

const PREFIX = '#r='
const MAX_LENGTH = 8000

// the whole recipe travels in the link, after the #, so it never reaches the server
export async function toLink(recipe: Recipe): Promise<string> {
  const { title, description, minutes, uses, missing, steps } = recipe
  const json = JSON.stringify([title, description, minutes, uses, missing, steps])
  const small = new Blob([json]).stream().pipeThrough(new CompressionStream('deflate-raw'))
  const bytes = new Uint8Array(await new Response(small).arrayBuffer())
  const code = btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
  return `${location.origin}${location.pathname}${PREFIX}${code}`
}

// null if the link has no recipe or was cut off
export async function fromLink(hash: string): Promise<Recipe | null> {
  if (!hash.startsWith(PREFIX) || hash.length > MAX_LENGTH) return null
  try {
    const code = hash.slice(PREFIX.length).replaceAll('-', '+').replaceAll('_', '/')
    const bytes = Uint8Array.from(atob(code), (c) => c.charCodeAt(0))
    const full = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
    const [title, description, minutes, uses, missing, steps] = await new Response(full).json()
    const texts = [title, description].every((t) => typeof t === 'string')
    const lists = [uses, missing, steps].every(
      (list) => Array.isArray(list) && list.every((t) => typeof t === 'string'),
    )
    if (!texts || !lists || !Number.isInteger(minutes) || !steps.length) return null
    return { title, description, minutes, uses, missing, steps }
  } catch {
    return null
  }
}
