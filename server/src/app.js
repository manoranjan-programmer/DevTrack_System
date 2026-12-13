import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config/env.js';
import { connectToDatabase } from './db/connect.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { requireAllowedOrigin } from './middleware/requireAllowedOrigin.js';
import authRoutes from './routes/authRoutes.js';
import projectRoutes from './routes/projectRoutes.js';
import issueRoutes from './routes/issueRoutes.js';
import commentRoutes from './routes/commentRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import testCaseRoutes from './routes/testCaseRoutes.js';

export const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      callback(null, origin && config.clientOrigins.includes(origin) ? origin : false);
    },
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization'],
  }),
);
app.use(requireAllowedOrigin);
app.use(cookieParser());
app.use(express.json({ limit: '100kb' }));

app.get('/api/v1/health', (_request, response) => {
  response.status(200).json({
    success: true,
    message: 'DevTrack API is healthy',
    data: { status: 'ok' },
  });
});

app.use('/api/v1', async (_request, _response, next) => {
  try {
    await connectToDatabase();
    next();
  } catch (error) {
    next(error);
  }
});

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/dashboard', dashboardRoutes);
app.use('/api/v1/notifications', notificationRoutes);
app.use('/api/v1', commentRoutes);
app.use('/api/v1', testCaseRoutes);
app.use('/api/v1/projects', projectRoutes);
app.use('/api/v1/issues', issueRoutes);
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
