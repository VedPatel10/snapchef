import { createServer } from 'node:http'

const replies = {
  ingredients: {
    items: [
      { looks: 'brown eggs', foods: ['Egg'], kind: 'main' },
      { looks: 'round and red', foods: ['tomato'], kind: 'main' },
      { looks: 'red package', foods: ['meat'], kind: 'main' },
    ],
  },
  recipes: {
    recipes: [
      {
        title: 'Test kitchen eggs',
        description: 'From the fake AI.',
        minutes: 12,
        uses: ['egg', 'tomato'],
        missing: [],
        steps: ['Cook for 1 second.', 'Eat.'],
      },
    ],
  },
}

createServer(async (req, res) => {
  let body = ''
  for await (const chunk of req) body += chunk
  res.setHeader('content-type', 'application/json')
  if (!body) return res.end('{}')
  const { name } = JSON.parse(body).response_format.json_schema
  const again = name === 'recipes' && !body.includes('seen\\":[]')
  res.end(
    JSON.stringify({
      choices: [
        {
          message: {
            role: 'assistant',
            content: JSON.stringify(replies[name]).replace(
              'Test kitchen',
              again ? 'Second try' : 'Test kitchen',
            ),
          },
        },
      ],
    }),
  )
}).listen(3103)
