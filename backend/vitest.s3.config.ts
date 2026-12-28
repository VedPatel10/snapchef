import { defineConfig } from 'vitest/config'

// needs: uvx --from 'moto[server]' moto_server -p 5555
export default defineConfig({ test: { include: ['test/s3/*.test.ts'] } })
