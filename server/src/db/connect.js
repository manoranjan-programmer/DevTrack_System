import mongoose from 'mongoose';
import { config } from '../config/env.js';

export async function connectToDatabase() {
  await mongoose.connect(config.mongoUri);
  console.log('Connected to MongoDB');
}

export async function disconnectFromDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
