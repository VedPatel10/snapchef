import type { Recipe } from '../ai/types.ts'

interface SavedRecipe {
  title: string
  description: string
  minutes: number
  ingredients: string[]
  steps: string[]
}

const words = (name: string) =>
  name
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean)
    .map((w) => w.replace(/(?<=..)(oes|s)$/, (end) => (end === 'oes' ? 'o' : '')))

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

export function fromCookbook(have: string[]): Recipe[] {
  return COOKBOOK.map(({ ingredients, ...recipe }) => {
    const uses = ingredients.filter((i) => have.some((h) => sameIngredient(h, i)))
    const missing = ingredients.filter((i) => !uses.includes(i))
    return { ...recipe, uses, missing }
  })
    .filter((r) => r.uses.length > 0)
    .sort((a, b) => a.missing.length - b.missing.length || b.uses.length - a.uses.length)
    .slice(0, 3)
}

export const COOKBOOK: SavedRecipe[] = [
  {
    title: 'Tomato basil pasta',
    description: 'A quick sauce of burst tomatoes and garlic.',
    minutes: 25,
    ingredients: ['pasta', 'tomato', 'garlic', 'basil'],
    steps: [
      'Boil the pasta in salted water. Save a cup of the water before draining.',
      'Cook sliced garlic in olive oil over medium heat for 1 minute.',
      'Add chopped tomatoes and salt. Cook for 10 minutes until saucy.',
      'Toss in the pasta with a splash of the saved water, then add torn basil.',
    ],
  },
  {
    title: 'Shakshuka',
    description: 'Eggs cooked gently in spiced tomato and pepper sauce.',
    minutes: 35,
    ingredients: ['egg', 'tomato', 'bell pepper', 'onion', 'garlic', 'cumin'],
    steps: [
      'Soften sliced onion and pepper in oil for 8 minutes.',
      'Stir in garlic and cumin for 1 minute.',
      'Add chopped tomatoes and simmer for 12 minutes until thick.',
      'Make small wells, crack in the eggs, cover, and cook for 6 to 8 minutes until the whites and yolks are firm.',
    ],
  },
  {
    title: 'Vegetable omelette',
    description: 'A fast meal for whatever vegetables are left over.',
    minutes: 15,
    ingredients: ['egg', 'tomato', 'onion'],
    steps: [
      'Cook chopped onion in a little oil for 5 minutes.',
      'Add chopped tomato and cook for 2 minutes. Set aside.',
      'Pour beaten eggs into the pan and cook over medium-low heat until fully set.',
      'Add the vegetables, fold and serve.',
    ],
  },
  {
    title: 'Roasted vegetables',
    description: 'One tray, crisp edges, very little work.',
    minutes: 45,
    ingredients: ['carrot', 'potato', 'onion', 'bell pepper'],
    steps: [
      'Heat the oven to 220°C (425°F).',
      'Cut everything into even 3 cm pieces.',
      'Toss with oil, salt and pepper, and spread out on a tray.',
      'Roast for 35 minutes, turning once, until browned.',
    ],
  },
  {
    title: 'Carrot and potato soup',
    description: 'Smooth, filling and cheap.',
    minutes: 40,
    ingredients: ['carrot', 'potato', 'onion', 'garlic'],
    steps: [
      'Soften chopped onion and garlic in oil for 5 minutes.',
      'Add chopped carrots and potatoes, and cover with water.',
      'Simmer for 25 minutes until very soft.',
      'Blend until smooth, then season.',
    ],
  },
  {
    title: 'Chopped garden salad',
    description: 'Crunchy and ready in ten minutes.',
    minutes: 10,
    ingredients: ['tomato', 'cucumber', 'red onion', 'lemon'],
    steps: [
      'Chop the tomatoes, cucumber and onion into small, even pieces.',
      'Dress with lemon juice, olive oil and salt.',
      'Rest for 5 minutes before serving.',
    ],
  },
  {
    title: 'Stuffed peppers',
    description: 'Soft roasted peppers filled with tomato rice.',
    minutes: 55,
    ingredients: ['bell pepper', 'rice', 'tomato', 'onion', 'garlic'],
    steps: [
      'Heat the oven to 200°C (400°F) and cook the rice.',
      'Soften chopped onion and garlic, then add chopped tomatoes for 5 minutes.',
      'Mix with the rice and season.',
      'Fill halved peppers and bake for 30 minutes until tender.',
    ],
  },
  {
    title: 'Garlic mushrooms on toast',
    description: 'Golden mushrooms on crisp bread.',
    minutes: 15,
    ingredients: ['mushroom', 'garlic', 'bread', 'butter'],
    steps: [
      'Cook sliced mushrooms in butter over high heat for 7 minutes without crowding the pan.',
      'Add chopped garlic for the last minute.',
      'Pile onto hot toast and season.',
    ],
  },
  {
    title: 'Broccoli stir-fry',
    description: 'Crisp vegetables in a simple soy sauce.',
    minutes: 20,
    ingredients: ['broccoli', 'carrot', 'garlic', 'soy sauce', 'rice'],
    steps: [
      'Cook the rice.',
      'Stir-fry sliced carrot and broccoli in hot oil for 5 minutes.',
      'Add garlic for 1 minute, then soy sauce and a splash of water.',
      'Serve over the rice.',
    ],
  },
  {
    title: 'Asparagus and ham frittata',
    description: 'A thick baked omelette that uses up odds and ends.',
    minutes: 30,
    ingredients: ['egg', 'asparagus', 'ham', 'spring onion'],
    steps: [
      'Heat the oven to 190°C (375°F).',
      'Cook chopped asparagus in an ovenproof pan with a little oil for 4 minutes.',
      'Add sliced spring onion and torn ham.',
      'Pour in beaten eggs and bake for 15 minutes until set in the middle.',
    ],
  },
  {
    title: 'Avocado egg toast',
    description: 'Creamy avocado, a firm egg and sharp tomato.',
    minutes: 12,
    ingredients: ['egg', 'avocado', 'tomato', 'bread'],
    steps: [
      'Boil the eggs for 10 minutes, then cool and peel.',
      'Mash the avocado with salt and pepper.',
      'Spread on toast and top with sliced egg and tomato.',
    ],
  },
  {
    title: 'Pan-seared salmon with onions',
    description: 'Crisp-skinned salmon over soft, sweet onions.',
    minutes: 30,
    ingredients: ['salmon', 'red onion', 'lemon'],
    steps: [
      'Cook sliced onions in oil over medium-low heat for 15 minutes until soft. Set aside.',
      'Pat the salmon dry and season it.',
      'Cook skin side down over medium-high heat for 5 minutes, then flip for 3 minutes, until it reaches 63°C (145°F) inside.',
      'Serve over the onions with a squeeze of lemon.',
    ],
  },
  {
    title: 'Salmon rice bowl',
    description: 'Flaked salmon with quick pickled onion.',
    minutes: 30,
    ingredients: ['salmon', 'red onion', 'rice', 'cucumber', 'soy sauce'],
    steps: [
      'Cook the rice. Cover sliced onion with vinegar and a pinch of salt.',
      'Roast the salmon at 200°C (400°F) for 12 minutes, until it reaches 63°C (145°F) inside.',
      'Flake over the rice with sliced cucumber, the onion and soy sauce.',
    ],
  },
  {
    title: 'Mushroom and onion pasta',
    description: 'Deeply browned mushrooms with garlic.',
    minutes: 25,
    ingredients: ['mushroom', 'garlic', 'red onion', 'pasta'],
    steps: [
      'Boil the pasta and save a cup of its water.',
      'Brown sliced mushrooms in oil over high heat for 8 minutes.',
      'Add sliced onion for 4 minutes, then garlic for 1 minute.',
      'Toss with the pasta and a splash of the water.',
    ],
  },
  {
    title: 'Mushroom omelette',
    description: 'Savoury mushrooms in soft, fully set eggs.',
    minutes: 15,
    ingredients: ['egg', 'mushroom', 'chives'],
    steps: [
      'Brown sliced mushrooms in oil for 6 minutes. Set aside.',
      'Cook beaten eggs over medium-low heat until fully set.',
      'Fill with the mushrooms and chives, then fold.',
    ],
  },
  {
    title: 'Hearty vegetable soup',
    description: 'A big pot of winter vegetables.',
    minutes: 45,
    ingredients: ['carrot', 'celery', 'cabbage', 'onion'],
    steps: [
      'Soften chopped onion, carrot and celery in oil for 8 minutes.',
      'Cover with water, season, and simmer for 15 minutes.',
      'Add shredded cabbage and simmer for 12 minutes more.',
    ],
  },
  {
    title: 'Carrot and fennel slaw',
    description: 'Raw, crisp and lightly aniseed.',
    minutes: 15,
    ingredients: ['carrot', 'fennel', 'cabbage', 'lemon'],
    steps: [
      'Finely shred the cabbage and fennel, and grate the carrot.',
      'Toss with lemon juice, oil and salt.',
      'Rest for 10 minutes to soften slightly.',
    ],
  },
]
