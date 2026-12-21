import { getGitHubApp } from '../config/githubApp.js';
import logger from '../config/logger.js';

/**
 * Helper to call GitHub REST APIs on behalf of a user.
 */
async function githubFetch(path, userToken, options = {}) {
  const method = options.method || 'GET';
  const body = options.body;
  const headers = options.headers || {};

  const fetchOptions = {
    method,
    headers: {
      'Authorization': `Bearer ${userToken}`,
      'User-Agent': 'ReviewerAI-Backend',
      'Accept': 'application/vnd.github+json',
      ...headers
    }
  };

  if (body) {
    fetchOptions.body = JSON.stringify(body);
    fetchOptions.headers['Content-Type'] = 'application/json';
  }

  const url = `https://api.github.com${path}`;
  const response = await fetch(url, fetchOptions);

  if (!response.ok) {
    const err = new Error(`GitHub API responded with status ${response.status}`);
    err.status = response.status;
    throw err;
  }

  // Handle diff responses which are text based
  if (headers['Accept'] === 'application/vnd.github.v3.diff') {
    return response.text();
  }

  return response.json();
}

/**
 * Lists user repositories directly via OAuth user access token (GET /user/repos).
 */
export async function fetchUserRepos(userToken) {
  const data = await githubFetch('/user/repos?sort=updated&per_page=100', userToken);
  return Array.isArray(data) ? data : (data.repositories || []);
}

/**
 * Lists active (open) Pull Requests in a repository.
 */
export async function fetchRepoPulls(userToken, owner, repo) {
  return githubFetch(`/repos/${owner}/${repo}/pulls?state=open`, userToken);
}

/**
 * Fetches the raw diff content of a specific Pull Request.
 */
export async function fetchPullRequestDiff(userToken, owner, repo, pullNumber) {
  return githubFetch(`/repos/${owner}/${repo}/pulls/${pullNumber}`, userToken, {
    headers: { 'Accept': 'application/vnd.github.v3.diff' }
  });
}

/**
 * Fetches the installation ID of the App associated with a repository.
 * Requires user authentication token.
 */
export async function fetchRepoInstallationId(userToken, owner, repo) {
  const app = getGitHubApp();
  if (app && app.octokit) {
    try {
      const response = await app.octokit.request('GET /repos/{owner}/{repo}/installation', {
        owner,
        repo
      });
      return response.data.id;
    } catch (err) {
      logger.warn(`GitHub App installation lookup failed (${err.status || 'unavailable'})`);
    }
  }

  const data = await githubFetch(`/repos/${owner}/${repo}/installation`, userToken);
  return data.id;
}

/**
 * Posts review findings and overall summary comments back to the GitHub PR as the App bot.
 */
export async function postPullRequestReviewAsApp(installationId, owner, repo, pullNumber, reviewResult) {
  const octokit = await getInstallationClient(installationId);
  const { summary, reviews, qualityScore } = reviewResult;

  // Format comments to match GitHub API format
  // Endpoint expects comments array: [{ path, line, body, side: 'RIGHT' }]
  const comments = (reviews || []).map(r => ({
    path: r.file,
    line: r.line,
    body: `### 🤖 ReviewerAI: ${r.title}\n\n**Severity**: \`${r.severity.toUpperCase()}\`\n\n${r.description}\n\n${
      r.suggestedFix ? `**Suggested Fix**:\n${r.suggestedFix}` : ''
    }\n\n${
      r.exampleCode ? `**Example Fix**:\n\`\`\`javascript\n${r.exampleCode}\n\`\`\`` : ''
    }`,
    side: 'RIGHT'
  }));

  // Create PR review using the App's Installation client
  try {
    return await octokit.request('POST /repos/{owner}/{repo}/pulls/{pull_number}/reviews', {
      owner,
      repo,
      pull_number: parseInt(pullNumber, 10),
      body: `### 🤖 ReviewerAI Feedback Summary\n\n**Quality Score**: \`${qualityScore}/100\`\n\n${summary}`,
      event: 'COMMENT',
      comments
    });
  } catch (error) {
    throw new Error(`GitHub review failed with status ${error.status || 'unavailable'}`);
  }
}

/**
 * Resolves an authenticated Octokit client instance for a specific GitHub App installation.
 * Useful for headless server-to-server operations (like Webhooks).
 */
export async function getInstallationClient(installationId) {
  const app = getGitHubApp();
  if (!app) {
    throw new Error('GitHub App is not initialized or configured. Check GITHUB_APP_ID and GITHUB_PRIVATE_KEY_PATH.');
  }

  const numericInstallationId = Number(installationId);

  const octokit = await app.getInstallationOctokit(numericInstallationId);
  return octokit;
}
