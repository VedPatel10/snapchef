const SECONDS = { h: 3600, m: 60, s: 1 }
const TIME = /(\d+)(?:\s*(?:-|\u2013|to)\s*\d+)?[\s-]*(hour|minute|min|second|sec)s?\b/gi

// "5 to 7 minutes" gives 5, better to check early than burn it
export function timesIn(step: string): { label: string; seconds: number }[] {
  return [...step.matchAll(TIME)].map(([, amount, unit]) => {
    const key = unit[0].toLowerCase() as keyof typeof SECONDS
    const name = { h: 'hour', m: 'min', s: 'sec' }[key]
    return { label: `${amount} ${name}`, seconds: Number(amount) * SECONDS[key] }
  })
}

export function clock(seconds: number): string {
  const left = Math.max(0, Math.ceil(seconds))
  const minutes = Math.floor(left / 60)
  return `${minutes}:${String(left % 60).padStart(2, '0')}`
}
