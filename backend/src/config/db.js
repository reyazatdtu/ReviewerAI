import mongoose from 'mongoose';
import logger from './logger.js';

/**
 * Connects to MongoDB database.
 * Bypasses fatal exceptions to allow stateless-only modes if MongoDB is not running locally.
 */
export async function connectDB() {
  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/ai-code-review';
  
  try {
    // Monitor connection states using winston logger
    mongoose.connection.on('connected', () => {
      logger.info('💚 MongoDB connected successfully');
    });

    mongoose.connection.on('error', (err) => {
      logger.error('⚠️ MongoDB connection error occurred:', err);
    });

    mongoose.connection.on('disconnected', () => {
      logger.warn('⚠️ MongoDB disconnected');
    });

    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000 // Timeout after 5s
    });
    
    return true;
  } catch (error) {
    logger.error(`❌ Failed to connect to MongoDB on startup: ${error.message}`);
    logger.warn('⚠️ Running without database persistence. User profiles and history will be memory/stateless only.');
    return false;
  }
}
