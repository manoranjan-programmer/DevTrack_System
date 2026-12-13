import { config } from './src/config/env.js';
import { connectToDatabase, disconnectFromDatabase } from './src/db/connect.js';
import { app } from './src/app.js';

async function startServer() {
  await connectToDatabase();
  const server = app.listen(config.port, () => {
    console.log(`DevTrack API listening on port ${config.port}`);
  });

  let isShuttingDown = false;
  async function shutdown(signal) {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log(`${signal} received; closing HTTP server`);

    server.close(async (error) => {
      if (error) {
        console.error('Failed to close HTTP server cleanly', error);
        process.exitCode = 1;
      }

      try {
        await disconnectFromDatabase();
      } catch (disconnectError) {
        console.error('Failed to disconnect from MongoDB cleanly', disconnectError);
        process.exitCode = 1;
      }
    });
  }

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

if (!process.env.VERCEL) {
  startServer().catch((error) => {
    console.error('Failed to start DevTrack API', error);
    process.exitCode = 1;
  });
}

export { app };
export default app;
