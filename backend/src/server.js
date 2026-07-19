import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import authRouter from './routes/auth.js';
import githubRouter from './routes/github.js';
import reviewsRouter from './routes/reviews.js';
import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import { webhookMiddleware } from './config/webhooks.js';
import { getGitHubApp } from './config/githubApp.js';
import { validateConfig } from './config/configValidator.js';
import logger from './config/logger.js';

// Load environment variables
dotenv.config();

// Run Configuration validation
validateConfig();

const app = express();
const PORT = process.env.PORT || 5000;

// Dynamic CORS origin configuration
const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:3000',
  ...(process.env.FRONTEND_URL ? process.env.FRONTEND_URL.split(',').map(url => url.trim()) : [])
];

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (like webhooks, curl, server-to-server)
    if (!origin) return callback(null, true);
    
    if (
      allowedOrigins.includes(origin) ||
      origin.endsWith('.vercel.app') ||
      process.env.NODE_ENV !== 'production'
    ) {
      return callback(null, true);
    }
    
    logger.warn(`⚠️ Blocked CORS request from origin: ${origin}`);
    return callback(new Error(`CORS policy does not allow access from origin: ${origin}`));
  },
  credentials: true
}));

// Parse request bodies
app.use(express.json());

// Auth routes
app.use('/api/auth', authRouter);

// GitHub App routes
app.use('/api/github', githubRouter);

// AI Review routes
app.use('/api/reviews', reviewsRouter);

// GitHub App Webhooks
app.use('/api/webhooks', webhookMiddleware);

// API Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    env: {
      nodeEnv: process.env.NODE_ENV || 'development',
      hasGithubAppId: !!process.env.GITHUB_APP_ID,
      hasGeminiKey: !!process.env.GEMINI_API_KEY,
      dbConnected: mongoose.connection.readyState === 1
    }
  });
});

// Connect to Database and start listener
connectDB().then(() => {
  // Initialize GitHub App client configuration check
  getGitHubApp();

  if (process.env.NODE_ENV !== 'test') {
    app.listen(PORT, () => {
      logger.info(`🚀 Server running on http://localhost:${PORT}`);
      logger.info(`🔌 Health check available at http://localhost:${PORT}/api/health`);
    });
  }
});

export default app;
