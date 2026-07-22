import express from 'express';
import mongoose from 'mongoose';
import { authenticateJWT } from '../middlewares/auth.js';
import { fetchPullRequestDiff, fetchRepoInstallationId, postPullRequestReviewAsApp } from '../services/github.js';
import { reviewCode } from '../services/ai.js';
import Review from '../models/Review.js';
import logger from '../config/logger.js';

const router = express.Router();

router.use(authenticateJWT);

/**
 * POST /api/reviews/repos/:owner/:repo/pulls/:number
 * Fetches the PR diff and runs the AI review.
 */
router.post('/repos/:owner/:repo/pulls/:number', async (req, res) => {
  const { owner, repo, number } = req.params;
  const bodyDiff = req.body?.diff;

  try {
    let diff = bodyDiff;

    // 1. Retrieve the code changes from GitHub if not provided in request body
    if (!diff || typeof diff !== 'string' || diff.trim() === '') {
      logger.info(`[ReviewerAI] Fetching diff for PR #${number} in ${owner}/${repo}`);
      try {
        diff = await fetchPullRequestDiff(req.user.githubToken, owner, repo, number);
      } catch (diffErr) {
        logger.warn(`⚠️ Could not fetch PR diff from GitHub directly: ${diffErr.message}`);
      }
    }

    if (!diff || typeof diff !== 'string' || diff.trim() === '') {
      return res.status(400).json({ 
        error: 'No code changes found in this Pull Request (empty diff).' 
      });
    }

    // 2. Perform the generative AI review on the diff
    logger.info(`[ReviewerAI] Triggering Gemini code review analysis...`);
    const reviewResult = await reviewCode(diff);

    // 3. Save review history to MongoDB if connected
    try {
      if (mongoose.connection.readyState === 1) {
        await Review.findOneAndUpdate(
          { owner, repo, pullNumber: number },
          {
            qualityScore: reviewResult.qualityScore,
            summary: reviewResult.summary,
            reviews: reviewResult.reviews,
            createdAt: new Date()
          },
          { upsert: true, new: true }
        );
        logger.info(`📝 Review saved/updated in MongoDB for PR #${number} in ${owner}/${repo}`);
      }
    } catch (dbErr) {
      logger.warn(`⚠️ Could not save review details to database: ${dbErr.message}`);
    }

    // 4. Send back structured JSON reviews
    res.json(reviewResult);
  } catch (error) {
    const status = error.status || 500;
    logger.error(`[ReviewerAI] Failed to process AI review: ${error.message}`);
    res.status(status).json({
      success: false,
      error: error.message || 'Gemini service unavailable after 3 retries.'
    });
  }

});

/**
 * POST /api/reviews/repos/:owner/:repo/pulls/:number/publish
 * Publishes the saved AI review comments back to the GitHub PR.
 */
router.post('/repos/:owner/:repo/pulls/:number/publish', async (req, res) => {
  const { owner, repo, number } = req.params;
  const { reviewResult, installationId } = req.body;

  try {
    let reviewData = reviewResult;

    // Load from database if not explicitly sent in POST payload
    if (!reviewData && mongoose.connection.readyState === 1) {
      reviewData = await Review.findOne({ owner, repo, pullNumber: number }).sort({ createdAt: -1 });
    }

    if (!reviewData) {
      return res.status(404).json({ 
        error: 'No review history found. Please run a code review analysis first.' 
      });
    }

    // Resolve repository's GitHub App installation ID
    let finalInstId = installationId;
    if (!finalInstId) {
      logger.info(`[ReviewerAI] Resolving installation ID dynamically for ${owner}/${repo}...`);
      finalInstId = await fetchRepoInstallationId(req.user.githubToken, owner, repo);
    }

    if (!finalInstId) {
      return res.status(400).json({
        error: 'Could not resolve the GitHub App installation ID for this repository. Ensure the App is installed on this repository.'
      });
    }

    logger.info(`[ReviewerAI] Submitting review comments to GitHub PR #${number} via Installation ID ${finalInstId}...`);
    await postPullRequestReviewAsApp(finalInstId, owner, repo, number, reviewData);

    res.json({ 
      success: true, 
      message: 'AI Review comments successfully posted to your GitHub Pull Request by ReviewerAI[bot]!' 
    });
  } catch (error) {
    logger.error(`[ReviewerAI] Failed to publish review to GitHub PR #${number}: ${error.message}`);
    
    // Map missing installation (404) to clean 400 Bad Request response
    if (error.message.includes('status 404')) {
      return res.status(400).json({
        error: 'The GitHub App is not installed on this repository. Please install it to enable code reviews.'
      });
    }

    res.status(500).json({ 
      error: error.message || 'Failed to submit review comments to GitHub.' 
    });
  }
});

/**
 * GET /api/reviews/stats
 * Aggregates statistics about generated reviews.
 */
router.get('/stats', async (req, res) => {
  try {
    let totalReviews = 0;
    let avgScore = 0;

    if (mongoose.connection.readyState === 1) {
      totalReviews = await Review.countDocuments();
      const aggregationResult = await Review.aggregate([
        {
          $group: {
            _id: null,
            averageScore: { $avg: '$qualityScore' }
          }
        }
      ]);
      if (aggregationResult.length > 0) {
        avgScore = Math.round(aggregationResult[0].averageScore);
      }
    }

    res.json({
      totalReviews,
      averageScore: avgScore || 0
    });
  } catch (error) {
    logger.error(`Failed to fetch review stats: ${error.message}`);
    res.status(500).json({ error: 'Failed to fetch statistics' });
  }
});

/**
 * GET /api/reviews/history
 * Returns the recent review logs.
 */
router.get('/history', async (req, res) => {
  try {
    let history = [];
    if (mongoose.connection.readyState === 1) {
      history = await Review.find().sort({ createdAt: -1 }).limit(10);
    }
    res.json({ history });
  } catch (error) {
    logger.error(`Failed to fetch review history: ${error.message}`);
    res.status(500).json({ error: 'Failed to fetch review history' });
  }
});

export default router;
