import { app } from './app.js';
import { env, assertSupabaseConfigured } from './config/env.js';

try {
  assertSupabaseConfigured();
  const server = app.listen(env.PORT, () => {
    console.log(`RideFlow API listening on port ${env.PORT} (${env.NODE_ENV})`);
  });

  const shutdown = (signal) => {
    console.log(`${signal} received. Closing HTTP server...`);
    server.close((error) => {
      if (error) {
        console.error('Error while closing server:', error);
        process.exit(1);
      }
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
