import express from 'express';
import mongoose from 'mongoose';
import { signToken } from '../config/jwt.js';
import { authenticateJWT } from '../middlewares/auth.js';
import User from '../models/User.js';
import logger from '../config/logger.js';

const router = express.Router();

/**
 * GET /api/auth/github
 * Redirects the browser to GitHub's OAuth login screen.
 */
router.get('/github', (req, res) => {
  const clientId = process.env.GITHUB_CLIENT_ID;
  if (!clientId) {
    logger.error('GitHub Client ID is not configured in backend environment');
    return res.status(500).json({ 
      error: 'GitHub Client ID is not configured. Please fill in GITHUB_CLIENT_ID in your backend .env file.' 
    });
  }

  const githubAuthUrl = `https://github.com/login/oauth/authorize?client_id=${clientId}&scope=read:user%20repo%20read:org`;
  res.redirect(githubAuthUrl);
});

/**
 * GET /api/auth/github/callback
 * Target callback for GitHub OAuth redirect. Receives code, requests user token, signs local JWT.
 */
router.get('/github/callback', async (req, res) => {
  const { code } = req.query;
  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';

  if (!code) {
    logger.warn('OAuth Callback invoked without authorization code parameter');
    return res.redirect(`${frontendUrl}/auth/callback?error=Authorization+code+missing`);
  }

  try {
    // Exchange standard authorization code for user access token
    const tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code
      })
    });

    const tokenData = await tokenResponse.json();
    
    if (tokenData.error) {
      logger.error(`GitHub token exchange error: ${tokenData.error_description}`);
      return res.redirect(`${frontendUrl}/auth/callback?error=${encodeURIComponent(tokenData.error_description || 'Token exchange failed')}`);
    }

    const accessToken = tokenData.access_token;
    console.log("GitHub Access Token:", accessToken ? accessToken.substring(0, 10) + "..." : "MISSING");
    logger.debug(`[OAuth] Access token received (scope: ${tokenData.scope || 'default'})`);

    // Fetch user details from GitHub REST API
    const userProfileResponse = await fetch('https://api.github.com/user', {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'User-Agent': 'ReviewerAI-Backend',
        'Accept': 'application/vnd.github+json'
      }
    });

    if (!userProfileResponse.ok) {
      throw new Error(`GitHub Profile API responded with status ${userProfileResponse.status}`);
    }

    const userProfile = await userProfileResponse.json();

    if (!userProfile.id) {
      logger.error('GitHub user profile parsing failed');
      return res.redirect(`${frontendUrl}/auth/callback?error=Failed+to+fetch+user+profile`);
    }

    // Embed profile and GitHub API user token into local stateless token
    const tokenPayload = {
      githubId: userProfile.id,
      login: userProfile.login,
      name: userProfile.name || userProfile.login,
      avatarUrl: userProfile.avatar_url,
      githubToken: accessToken,
      scope: tokenData.scope || ''
    };

    console.log("Token Payload before signing:", {
      githubId: tokenPayload.githubId,
      login: tokenPayload.login,
      name: tokenPayload.name,
      avatarUrl: tokenPayload.avatarUrl,
      githubTokenPrefix: tokenPayload.githubToken ? tokenPayload.githubToken.substring(0, 10) + '...' : 'MISSING'
    });

    const jwtToken = signToken(tokenPayload);

    // Upsert user profile to MongoDB if database is connected
    try {
      if (mongoose.connection.readyState === 1) {
        await User.findOneAndUpdate(
          { githubId: userProfile.id },
          {
            login: userProfile.login,
            name: userProfile.name || userProfile.login,
            avatarUrl: userProfile.avatar_url,
            lastLogin: new Date()
          },
          { upsert: true, new: true }
        );
        logger.info(`👤 User ${userProfile.login} profile saved/updated in MongoDB`);
      }
    } catch (dbErr) {
      logger.warn(`⚠️ Could not save user profile to database: ${dbErr.message}`);
    }

    // Redirect the user back to the React application callback page
    res.redirect(`${frontendUrl}/auth/callback?token=${jwtToken}`);
  } catch (error) {
    logger.error(`GitHub OAuth exception occurred: ${error.message}`);
    res.redirect(`${frontendUrl}/auth/callback?error=${encodeURIComponent(error.message || 'Authentication error')}`);
  }
});

/**
 * GET /api/auth/profile
 * JWT Protected endpoint. Decodes and returns current user details.
 */
router.get('/profile', authenticateJWT, (req, res) => {
  // If not testing, enforce that the JWT has the newer scopes
  if (process.env.NODE_ENV !== 'test') {
    const token = req.user.githubToken || '';
    const scope = req.user.scope || '';
    if (token.startsWith('gho_')) {
      if (!scope.includes('repo') || !scope.includes('read:org')) {
        logger.warn(`[Auth] User ${req.user.login} has stale OAuth scopes: "${scope}". Invalidating session.`);
        return res.status(401).json({ error: 'Stale OAuth scope. Re-authentication required.' });
      }
    }
  }

  res.json({
    user: {
      githubId: req.user.githubId,
      login: req.user.login,
      name: req.user.name,
      avatarUrl: req.user.avatarUrl
    }
  });
});

export default router;
