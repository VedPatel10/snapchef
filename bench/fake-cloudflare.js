// loaded into the server by memory.js, so no real AI is used
const realFetch = globalThis.fetch
const replies = {
  ingredients: { items: [{ looks: 'brown', foods: ['egg'], kind: 'main' }] },
  places: { items: [{ name: 'egg', box_2d: [1, 1, 500, 500] }] },
}

globalThis.fetch = async (url, init) => {
  if (!String(url).startsWith('https://api.cloudflare.com/')) return realFetch(url, init)
  // as slow as the real one, so requests pile up
  await new Promise((done) => setTimeout(done, 2000))
  const { name } = JSON.parse(init.body).response_format.json_schema
  return Response.json({ choices: [{ message: { content: JSON.stringify(replies[name]) } }] })
}
