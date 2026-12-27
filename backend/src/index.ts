import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { createStorage } from './storage/index.ts';

const config = loadConfig();
const storage = createStorage(config);
const server = createApp({ config, storage }).listen(config.PORT, (err) => {
  if (err) throw err;
  console.log(`SnapChef API listening on http://localhost:${config.PORT}`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => server.close());
}
