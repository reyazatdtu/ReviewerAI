import express from 'express';
import { authenticateJWT } from '../middlewares/auth.js';
import {
  fetchUserRepos,
  fetchRepoPulls,
  fetchPullRequestDiff
} from '../services/github.js';
import logger from '../config/logger.js';

const router = express.Router();

// Secure all GitHub API endpoints
router.use(authenticateJWT);

/**
 * GET /api/github/repos
 * Retrieves user repositories directly via OAuth access token.
 */
router.get('/repos', async (req, res) => {
  try {
    if (!req.user || !req.user.githubToken) {
      return res.status(401).json({ error: 'Missing GitHub OAuth token' });
    }
    const repositories = await fetchUserRepos(req.user.githubToken);
    res.json({ repositories });
  } catch (error) {
    logger.error(`Failed to retrieve user repositories: ${error.message}`);
    res.status(error.status || 500).json({ error: error.message || 'Failed to fetch repositories' });
  }
});

/**
 * GET /api/github/repos/:owner/:repo/pulls
 * Lists all active (open) pull requests in the specified repository.
 */
router.get('/repos/:owner/:repo/pulls', async (req, res) => {
  const { owner, repo } = req.params;
  try {
    const pulls = await fetchRepoPulls(req.user.githubToken, owner, repo);
    res.json({ pulls });
  } catch (error) {
    logger.error(`Failed to retrieve pull requests for ${owner}/${repo}: ${error.message}`);
    res.status(500).json({ error: error.message || 'Failed to fetch pull requests' });
  }
});

/**
 * GET /api/github/repos/:owner/:repo/pulls/:number/diff
 * Retrieves the raw patch/diff content of a pull request.
 */
router.get('/repos/:owner/:repo/pulls/:number/diff', async (req, res) => {
  const { owner, repo, number } = req.params;
  try {
    const diff = await fetchPullRequestDiff(req.user.githubToken, owner, repo, number);
    res.json({ diff });
  } catch (error) {
    logger.error(`Failed to retrieve diff for ${owner}/${repo}/pulls/${number}: ${error.message}`);
    res.status(500).json({ error: error.message || 'Failed to fetch PR diff' });
  }
});

export default router;
