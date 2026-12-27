import { defineConfig } from 'vitest/config';

// Needs an S3 server, so it runs separately from the unit tests.
// Start a free local one with: uvx --from 'moto[server]' moto_server -p 5555
export default defineConfig({ test: { include: ['test/s3/*.test.ts'] } });
