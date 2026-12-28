// Stands in for the AI service, so the full live flow can be tested for free.
import { createServer } from 'node:http';

const replies = {
  ingredients: { ingredients: ['Egg', 'tomato'] },
  recipes: {
    recipes: [{ title: 'Test kitchen eggs', description: 'From the fake AI.', minutes: 12, uses: ['egg', 'tomato'], missing: [], steps: ['Cook until firm.'] }],
  },
};

createServer(async (req, res) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  res.setHeader('content-type', 'application/json');
  if (!body) return res.end('{}');
  const { name } = JSON.parse(body).response_format.json_schema;
  res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify(replies[name]) } }] }));
}).listen(3103);
