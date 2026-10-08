// backend/config/env.js
const { z } = require('zod');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('production'),
  PORT: z.string().default('8080'),

  DB_HOST: z.string().min(1),
  DB_PORT: z.string().default('3306'),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string().min(1),
  DB_NAME: z.string().min(1),
  DB_SSL: z.string().optional(),

  JWT_SECRET: z.string().min(32, 'JWT_SECRET debe tener al menos 32 chars'),
  JWT_EXPIRES_IN: z.string().default('8h'),

  IMGBB_API_KEY: z.string().min(10),

  APP_ENCRYPTION_KEY: z.string().length(64,
    'APP_ENCRYPTION_KEY debe ser 64 hex chars (32 bytes)'),

  FRONTEND_URL: z.string().url().optional(),
  ALLOWED_ORIGINS: z.string().optional()
});

function validateEnv() {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    // eslint-disable-next-line no-console
    console.error('❌ Variables de entorno inválidas:',
      parsed.error.flatten().fieldErrors);
    process.exit(1);
  }
  return parsed.data;
}

module.exports = { validateEnv };