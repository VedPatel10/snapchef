// Load test of the API on this machine. AI calls are not included: they depend on the AI provider.
import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import autocannon from 'autocannon';
import { withServer } from './server.js';

const sharp = createRequire(new URL('../backend/package.json', import.meta.url))('sharp');
const boundary = 'snapchef-bench';

/** A 12-megapixel JPEG, about what a phone takes. Noise is blurred so the size is realistic. */
const width = 4032, height = 3024;
const photo = await sharp(randomBytes((width / 8) * (height / 8) * 3), { raw: { width: width / 8, height: height / 8, channels: 3 } })
  .resize(width, height).jpeg({ quality: 85 }).toBuffer();

const run = (options) => new Promise((resolve, reject) => autocannon(options, (err, r) => (err ? reject(err) : resolve(r))));
const summary = (r) => ({
  requestsPerSecond: Math.round(r.requests.average * 10) / 10,
  latencyMs: { p50: r.latency.p50, p97_5: r.latency.p97_5, p99: r.latency.p99 },
  completed: r['2xx'], failed: r.non2xx + r.errors + r.timeouts,
});

const results = await withServer(async (url) => {
  const recipes = await run({
    url: `${url}/api/recipes`, method: 'POST', connections: 20, duration: 10,
    headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ingredients: ['egg', 'tomato', 'onion'] }),
  });

  // Every upload is made unique by bytes after the image, so none is skipped as a duplicate.
  let n = 0;
  const upload = () => Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="photo"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`),
    photo, Buffer.from(String(n++).padStart(8, '0')), Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  const uploads = await run({
    url: `${url}/api/photos`, connections: 4, duration: 20, timeout: 30,
    requests: [{ method: 'POST', headers: { 'content-type': `multipart/form-data; boundary=${boundary}` }, setupRequest: (req) => ({ ...req, body: upload() }) }],
  });
  return { savedRecipes: summary(recipes), photoUploads: { photoMegabytes: +(photo.length / 1e6).toFixed(1), ...summary(uploads) } };
});

const report = { date: new Date().toISOString().slice(0, 10), machine: `${os.cpus()[0].model}, ${os.cpus().length} cores`, node: process.version, ...results };
await mkdir('results', { recursive: true });
await writeFile('results/api.json', JSON.stringify(report, null, 2) + '\n');
console.log(report);
