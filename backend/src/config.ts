import { z } from 'zod'

const schema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  DATA_DIR: z.string().default('.data'),
  // uses DATA_DIR when no bucket is set
  S3_BUCKET: z.string().min(1).optional(),
  S3_REGION: z.string().default('us-east-1'),
  S3_ENDPOINT: z.url().optional(),
  // tried first when set, AI_* below is then the backup
  CLOUDFLARE_ACCOUNT_ID: z.string().min(1).optional(),
  CLOUDFLARE_API_TOKEN: z.string().min(1).optional(),
  // recipes cost about 15 of the 10,000 free units per day
  CLOUDFLARE_DAILY_LIMIT: z.coerce.number().int().min(0).default(300),
  // any OpenAI compatible API
  AI_API_KEY: z.string().min(1).optional(),
  AI_MODEL: z.string().min(1).optional(),
  AI_BASE_URL: z.url().optional(),
  AI_REASONING: z.enum(['none', 'low', 'medium', 'high']).optional(),
  AI_DAILY_LIMIT: z.coerce.number().int().min(0).default(50),
  AI_VISITOR_LIMIT: z.coerce.number().int().min(0).default(10),
  // built frontend, only needed in production
  STATIC_DIR: z.string().min(1).optional(),
  // address ranges of the proxies in front, needed to tell visitors apart
  TRUST_PROXY: z.string().min(1).optional(),
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(60),
})

export type Config = z.infer<typeof schema>

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = schema.safeParse(env)
  if (!result.success) {
    throw new Error(`Invalid configuration:\n${z.prettifyError(result.error)}`)
  }
  return result.data
}
