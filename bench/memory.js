// fails if six people with huge photos would not fit on a 512 MB server
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { withServer } from './server.js'

const sharp = createRequire(new URL('../backend/package.json', import.meta.url))('sharp')
const LIMIT_MB = 450
const VISITORS = 6

// just under the 25 megapixel limit, sideways like phone photos, in every format
const formats = ['jpeg', 'png', 'webp']
const photos = await Promise.all(
  Array.from({ length: VISITORS }, (_, i) =>
    sharp({
      create: { width: 5760, height: 4320, channels: 3, background: `rgb(${i * 40},90,60)` },
    })
      .withMetadata({ orientation: 6 })
      .toFormat(formats[i % 3], { progressive: i > 2 })
      .toBuffer(),
  ),
)

const peak = await withServer(
  async (base, pid) => {
    let highest = 0
    const timer = setInterval(() => {
      const kilobytes = Number(execFileSync('ps', ['-o', 'rss=', '-p', String(pid)]))
      highest = Math.max(highest, kilobytes / 1024)
    }, 50)
    const post = async (path, body) => {
      const res = await fetch(`${base}/api/photos${path}`, { method: 'POST', body })
      if (!res.ok) throw new Error(`${path}: ${await res.text()}`)
      return res.json()
    }
    await Promise.all(
      photos.map(async (photo) => {
        const form = new FormData()
        form.append('photo', new Blob([photo]), 'photo')
        const { id } = await post('', form)
        await post(`/${id}/ingredients`)
        await post(`/${id}/boxes`)
      }),
    )
    clearInterval(timer)
    return Math.round(highest)
  },
  {
    args: ['--import', new URL('fake-cloudflare.js', import.meta.url).href],
    env: { CLOUDFLARE_ACCOUNT_ID: 'fake', CLOUDFLARE_API_TOKEN: 'fake', AI_VISITOR_LIMIT: '99' },
  },
)

console.log(`Peak memory with ${VISITORS} visitors: ${peak} MB on ${process.platform}`)
if (peak > LIMIT_MB) throw new Error(`Over the ${LIMIT_MB} MB limit`)
