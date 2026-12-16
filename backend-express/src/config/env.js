import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  SUPABASE_URL: z.string().url().optional(),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(1).optional(),
  RIDE_BASE_FARE: z.coerce.number().nonnegative().default(50),
  RIDE_FARE_PER_KM: z.coerce.number().nonnegative().default(12),
  MAX_RIDE_DISTANCE_KM: z.coerce.number().positive().default(250)
});

export const env = schema.parse(process.env);

export function assertSupabaseConfigured() {
  if (!env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY) {
    throw new Error('Supabase is not configured. Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in your environment.');
  }
}
