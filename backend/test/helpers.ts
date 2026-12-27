import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { onTestFinished } from 'vitest';
import { createApp } from '../src/app.ts';
import { loadConfig } from '../src/config.ts';
import { LocalStorage } from '../src/storage/local.ts';

export function testApp(env: Record<string, string> = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'snapchef-test-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const config = loadConfig(env);
  const storage = new LocalStorage(dir, config.PUBLIC_URL);
  return { app: createApp({ config, storage }), storage, config };
}

export function solidImage(width = 1200, height = 800) {
  return sharp({ create: { width, height, channels: 3, background: '#c33' } });
}
