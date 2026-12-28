export const words = (name: string) =>
  name
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean)
    .map((w) =>
      w
        .replace(/(?<=...)ies$/, 'y')
        .replace(/(o|ch|sh)es$/, '$1')
        .replace(/(?<=..)s$/, ''),
    )

// stricter: "eggs" is "egg" but "coconut" is not "coconut milk"
export function sameName(a: string, b: string): boolean {
  const name = words(a).join(' ')
  return name !== '' && name === words(b).join(' ')
}

// matches "red onions" to "onion" but not "eggplant" to "egg"
export function sameIngredient(a: string, b: string): boolean {
  const [x, y] = [words(a), words(b)]
  if (!x.length || !y.length) return false
  return x.every((w) => y.includes(w)) || y.every((w) => x.includes(w))
}
