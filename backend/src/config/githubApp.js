import { App } from '@octokit/app';
import fs from 'fs';
import path from 'path';
import logger from './logger.js';

let appInstance = null;

/**
 * Initializes and returns the global GitHub App instance using private key certificate.
 * Falls back to null if configuration is incomplete.
 */
export function getGitHubApp() {
  if (appInstance) return appInstance;

  const appId = process.env.GITHUB_APP_ID;
  const privateKeyPath = process.env.GITHUB_PRIVATE_KEY_PATH;
  const envPrivateKey = process.env.GITHUB_APP_PRIVATE_KEY;

  if (!appId) {
    logger.warn('⚠️ GitHub App ID is missing. Server will run in stateless/user mode.');
    return null;
  }

  let privateKey = null;

  if (envPrivateKey) {
    logger.info('🔑 Loading GitHub App Private Key from GITHUB_APP_PRIVATE_KEY environment variable...');
    privateKey = envPrivateKey.replace(/\\n/g, '\n');
  } else if (privateKeyPath) {
    logger.info(`🔑 Loading GitHub App Private Key from file path: ${privateKeyPath}`);
    const resolvedPath = path.resolve(privateKeyPath);
    if (!fs.existsSync(resolvedPath)) {
      logger.warn(`⚠️ Private key file not found at path: ${resolvedPath}`);
      return null;
    }
    privateKey = fs.readFileSync(resolvedPath, 'utf8');
  }

  if (!privateKey) {
    logger.warn('⚠️ Neither GITHUB_APP_PRIVATE_KEY nor GITHUB_PRIVATE_KEY_PATH is provided. Server will run in stateless/user mode.');
    return null;
  }

  try {
    const numericAppId = Number(appId);
    logger.debug(`[GitHubApp] Initializing App ID ${numericAppId}`);

    appInstance = new App({
      appId: numericAppId,
      privateKey,
      oauth: {
        clientId: process.env.GITHUB_CLIENT_ID,
        clientSecret: process.env.GITHUB_CLIENT_SECRET
      }
    });

    logger.info('🚀 GitHub App instance initialized successfully');
    return appInstance;
  } catch (error) {
    logger.error(`❌ Failed to initialize GitHub App client: ${error.message}`);
    return null;
  }
}
