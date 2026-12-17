import { env } from './config/env.js';
import { connectDatabase } from './config/database.js';
import { createApp } from './app.js';

async function bootstrap() {
  await connectDatabase(env.mongodbUri);
  const app = createApp();
  app.listen(env.port, () => {
    console.log(`TripMate backend listening on http://localhost:${env.port}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start TripMate backend:', err);
  process.exit(1);
});
