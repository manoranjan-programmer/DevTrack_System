import mongoose from 'mongoose';
import { config } from '../config/env.js';

const globalCache = (globalThis.__devtrackMongooseCache ??= {
  conn: null,
  promise: null,
});

export async function connectToDatabase() {
  if (mongoose.connection.readyState === 1) {
    globalCache.conn = mongoose.connection;
    return globalCache.conn;
  }

  if (!globalCache.promise) {
    globalCache.promise = mongoose
      .connect(config.mongoUri, {
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5000,
      })
      .then((instance) => {
        console.log('Connected to MongoDB');
        globalCache.conn = instance.connection;
        return globalCache.conn;
      })
      .catch((error) => {
        globalCache.promise = null;
        throw error;
      });
  }

  return globalCache.promise;
}

export async function disconnectFromDatabase() {
  globalCache.conn = null;
  globalCache.promise = null;
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
