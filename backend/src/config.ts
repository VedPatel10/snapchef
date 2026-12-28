import { z } from 'zod';

const schema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  // Address the browser uses to reach this API.
  PUBLIC_URL: z.url().default('http://localhost:3000'),
  DATA_DIR: z.string().default('.data'),
  // Photos go to S3 when a bucket is set, and to DATA_DIR otherwise.
  S3_BUCKET: z.string().min(1).optional(),
  S3_REGION: z.string().default('us-east-1'),
  S3_ENDPOINT: z.url().optional(),
  // Works with OpenAI, or any service that accepts OpenAI-style requests when AI_BASE_URL is set.
  AI_API_KEY: z.string().min(1).optional(),
  AI_MODEL: z.string().min(1).optional(),
  AI_BASE_URL: z.url().optional(),
  AI_DAILY_LIMIT: z.coerce.number().int().min(0).default(50),
  CORS_ORIGIN: z.string().default('http://localhost:4200'),
  // Number of reverse proxies in front of the app. Rate limiting needs the real client IP.
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(60),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = schema.safeParse(env);
  if (!result.success) {
    throw new Error(`Invalid configuration:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
