// Compares loading full photos and thumbnails in Chrome on a simulated phone connection.
// Usage: npm run images -- photo1.jpg photo2.jpg ...
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { withServer } from './server.js';

const files = process.argv.slice(2);
if (!files.length) throw new Error('Pass at least one photo');
const RUNS = 5;
const NETWORK = { offline: false, latency: 70, downloadThroughput: 10e6 / 8, uploadThroughput: 5e6 / 8 }; // 10 Mbps
const median = (list) => list.toSorted((a, b) => a - b)[Math.floor(list.length / 2)];

const photos = await withServer(async (base) => {
  const browser = await chromium.launch({ channel: process.env.CI ? undefined : 'chrome' });
  try {
    const out = [];
    for (const file of files) {
      const form = new FormData();
      form.append('photo', new Blob([await readFile(file)]), 'photo.jpg');
      const res = await fetch(`${base}/api/photos`, { method: 'POST', body: form });
      if (!res.ok) throw new Error(`${file}: ${await res.text()}`);
      const { imageUrl, thumbnailUrl } = await res.json();

      const measure = async (path) => {
        const times = [];
        for (let i = 0; i < RUNS; i++) {
          const context = await browser.newContext(); // Empty cache every time.
          const page = await context.newPage();
          await page.goto(`${base}/api/health`);
          const cdp = await context.newCDPSession(page);
          await cdp.send('Network.enable');
          await cdp.send('Network.emulateNetworkConditions', NETWORK);
          times.push(await page.evaluate(async (src) => {
            const start = performance.now();
            const img = new Image();
            img.src = src;
            await img.decode();
            return performance.now() - start;
          }, path));
          await context.close();
        }
        const bytes = (await (await fetch(base + path)).arrayBuffer()).byteLength;
        return { kilobytes: Math.round(bytes / 1000), medianMs: Math.round(median(times)) };
      };
      out.push({ full: await measure(imageUrl), thumbnail: await measure(thumbnailUrl) });
    }
    return out;
  } finally {
    await browser.close();
  }
});

const report = { date: new Date().toISOString().slice(0, 10), network: '10 Mbps, 70 ms latency (simulated)', runsPerImage: RUNS, photos };
await mkdir('results', { recursive: true });
await writeFile('results/images.json', JSON.stringify(report, null, 2) + '\n');
console.dir(report, { depth: 5 });
