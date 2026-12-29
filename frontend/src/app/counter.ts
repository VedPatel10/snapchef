type Name = 'visitors' | 'cooks' | 'photos' | 'recipes'

// the browser remembers that it was counted, so the server never needs to know who it is
export async function count(name: Name, once = false): Promise<void> {
  // not our own testing
  if (navigator.webdriver || location.hostname === 'localhost') return
  try {
    const key = `counted-${name}`
    if (once && localStorage.getItem(key)) return
    const res = await fetch('/api/count', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    })
    if (once && res.ok) localStorage.setItem(key, '1')
  } catch {
    // counting must never get in the way
  }
}
