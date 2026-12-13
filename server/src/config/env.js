import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });

const environmentSchema = z
  .object({
    NODE_ENV: z.preprocess(
      (value) => (typeof value === 'string' ? value.trim().toLowerCase() : value),
      z.enum(['development', 'test', 'production']).default('development'),
    ),
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    MONGODB_URI: z.string().trim().min(1).default('mongodb://127.0.0.1:27017/devtrack'),
    JWT_SECRET: z
      .string()
      .min(32, 'JWT_SECRET must be at least 32 characters')
      .refine((value) => !value.startsWith('replace-with-'), 'Replace the JWT_SECRET example value'),
    CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production') {
      if (env.MONGODB_URI.includes('127.0.0.1') || env.MONGODB_URI.includes('localhost')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['MONGODB_URI'],
          message: 'Production MONGODB_URI must point to a remote MongoDB Atlas cluster, not localhost',
        });
      }
      if (env.CLIENT_ORIGIN.includes('localhost') || env.CLIENT_ORIGIN.includes('127.0.0.1')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['CLIENT_ORIGIN'],
          message: 'Production CLIENT_ORIGIN must be set to the deployed frontend origin(s)',
        });
      }
    }
  });

const environment = environmentSchema.parse(process.env);

function parseClientOrigins(value) {
  return value.split(',').map((origin) => {
    const trimmedOrigin = origin.trim().replace(/\/+$/, '');
    const parsedOrigin = new URL(trimmedOrigin);

    if (parsedOrigin.origin !== trimmedOrigin) {
      throw new Error(`CLIENT_ORIGIN entries must be origins without paths: ${trimmedOrigin}`);
    }

    return parsedOrigin.origin;
  });
}

export const config = Object.freeze({
  nodeEnv: environment.NODE_ENV,
  port: environment.PORT,
  mongoUri: environment.MONGODB_URI,
  jwtSecret: environment.JWT_SECRET,
  clientOrigins: Object.freeze(parseClientOrigins(environment.CLIENT_ORIGIN)),
  jwtCookieName: 'devtrack_session',
  jwtExpiresIn: '7d',
  jwtCookieMaxAge: 7 * 24 * 60 * 60 * 1000,
});
