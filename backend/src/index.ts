import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { LocalStorage } from './storage/local.ts';

const config = loadConfig();
const storage = new LocalStorage(config.DATA_DIR, config.PUBLIC_URL);
const server = createApp({ config, storage }).listen(config.PORT, (err) => {
  if (err) throw err;
  console.log(`SnapChef API listening on http://localhost:${config.PORT}`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => server.close());
}
