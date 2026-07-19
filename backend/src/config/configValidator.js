import logger from './logger.js';
import fs from 'fs';
import path from 'path';

/**
 * Validates mandatory environment variables.
 * Fails hard in production, prints setup warnings in development.
 */
export function validateConfig() {
  const isProduction = process.env.NODE_ENV === 'production';
  const errors = [];
  const warnings = [];

  const requiredInProd = [
    'GITHUB_APP_ID',
    'GITHUB_CLIENT_ID',
    'GITHUB_CLIENT_SECRET',
    'GITHUB_WEBHOOK_SECRET',
    'JWT_SECRET',
    'GEMINI_API_KEY',
    'MONGODB_URI'
  ];

  // Validate JWT Secret (required in all environments for auth logic)
  if (!process.env.JWT_SECRET) {
    errors.push('JWT_SECRET is missing. This key is required to sign user login tokens.');
  }

  // Validate existence of keys in production
  if (isProduction) {
    requiredInProd.forEach(key => {
      if (!process.env[key]) {
        errors.push(`Missing mandatory environment variable: ${key}`);
      }
    });

    if (!process.env.GITHUB_APP_PRIVATE_KEY && !process.env.GITHUB_PRIVATE_KEY_PATH) {
      errors.push('Missing private key configuration: Provide either GITHUB_APP_PRIVATE_KEY or GITHUB_PRIVATE_KEY_PATH.');
    } else if (process.env.GITHUB_PRIVATE_KEY_PATH && !process.env.GITHUB_APP_PRIVATE_KEY) {
      const pKeyPath = path.resolve(process.env.GITHUB_PRIVATE_KEY_PATH);
      if (!fs.existsSync(pKeyPath)) {
        errors.push(`GitHub App Private Key file does not exist at path: ${pKeyPath}`);
      }
    }
  } else {
    // Compile warnings for missing variables in development
    const checkKeys = {
      GEMINI_API_KEY: 'AI Review Engine (will fallback to Mock Review Data)',
      GITHUB_APP_ID: 'GitHub App Integration (will disable repo discovery)',
      MONGODB_URI: 'Database history persistence (will run in memory/stateless mode)'
    };

    if (!process.env.GITHUB_APP_PRIVATE_KEY && !process.env.GITHUB_PRIVATE_KEY_PATH) {
      warnings.push('Neither GITHUB_APP_PRIVATE_KEY nor GITHUB_PRIVATE_KEY_PATH is set. Bot commenting will be disabled.');
    } else if (process.env.GITHUB_PRIVATE_KEY_PATH && !process.env.GITHUB_APP_PRIVATE_KEY) {
      const pKeyPath = path.resolve(process.env.GITHUB_PRIVATE_KEY_PATH);
      if (!fs.existsSync(pKeyPath)) {
        warnings.push(`Private key file not found at: ${pKeyPath}. Webhooks will fail signature verification.`);
      }
    }

    Object.entries(checkKeys).forEach(([key, description]) => {
      if (!process.env[key]) {
        warnings.push(`${key} is not set. Feature affected: ${description}`);
      }
    });
  }

  if (errors.length > 0) {
    logger.error('❌ CONFIGURATION VALIDATION FAILED:');
    errors.forEach(err => logger.error(`  - ${err}`));
    logger.error('Server cannot start. Please correct the issues in your .env file.');
    process.exit(1);
  }

  if (warnings.length > 0) {
    logger.warn('⚠️ Development Environment Warning checklist:');
    warnings.forEach(warn => logger.warn(`  - ${warn}`));
  } else {
    logger.info('💚 Configuration validation passed. All services initialized in live mode.');
  }
}
