import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Runs `work` against a fresh production build of the API in demo mode, so no AI is ever called. */
export async function withServer(work) {
  const port = 3110;
  const base = `http://localhost:${port}`;
  const data = await mkdtemp(join(tmpdir(), 'snapchef-bench-'));
  const child = spawn(process.execPath, ['dist/index.js'], {
    cwd: fileURLToPath(new URL('../backend', import.meta.url)),
    env: { PATH: process.env.PATH, PORT: port, DATA_DIR: data, RATE_LIMIT_PER_MINUTE: '100000000', NODE_ENV: 'production' },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  try {
    for (let i = 0; ; i++) {
      if (await fetch(`${base}/api/health`).then((r) => r.ok, () => false)) break;
      if (i > 50 || child.exitCode !== null) throw new Error('The server did not start');
      await new Promise((r) => setTimeout(r, 100));
    }
    return await work(base);
  } finally {
    // Wait for uploads that are still being written before deleting the folder.
    if (child.exitCode === null) {
      child.kill();
      await once(child, 'exit');
    }
    await rm(data, { recursive: true, force: true });
  }
}
