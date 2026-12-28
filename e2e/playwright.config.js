import { defineConfig } from '@playwright/test';

const server = (port, env) => ({
  command: 'node dist/index.js',
  cwd: '../backend',
  url: `http://localhost:${port}/api/health`,
  env: { PORT: String(port), DATA_DIR: `../e2e/test-results/data-${port}`, STATIC_DIR: '../frontend/dist/snapchef/browser', ...env },
});

// Build the backend and frontend first. These tests run the same files that get deployed.
export default defineConfig({
  testDir: '.',
  forbidOnly: !!process.env.CI,
  use: { channel: process.env.CI ? undefined : 'chrome', screenshot: 'only-on-failure' },
  webServer: [
    { command: 'node fake-ai.js', url: 'http://localhost:3103' },
    server(3101, {}),
    server(3102, { AI_API_KEY: 'fake', AI_MODEL: 'fake', AI_BASE_URL: 'http://localhost:3103' }),
  ],
});
