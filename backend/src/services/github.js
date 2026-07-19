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
  const installationId = options.installationId;

  console.log("=== GITHUB API REQUEST ===");
  console.log(`Request URL:        ${method} ${url}`);
  console.log("Authorization Header:", `Bearer ${userToken ? String(userToken).substring(0, 10) : 'undefined'}...`);
  console.log(`OAuth token prefix: ${userToken ? String(userToken).substring(0, 4) : 'undefined'}`);
  if (installationId) {
    console.log(`Installation ID:    ${installationId}`);
  }
  console.log("==========================");

  const response = await fetch(url, fetchOptions);

  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    const headersObj = {};
    response.headers.forEach((val, key) => {
      headersObj[key] = val;
    });

    let errJson = null;
    try {
      errJson = JSON.parse(errBody);
    } catch (e) {
      // Not JSON
    }

    console.error("--- GITHUB API FETCH ERROR ---");
    console.error(`Request URL:  ${method} ${url}`);
    console.error(`HTTP Status:  ${response.status} ${response.statusText}`);
    console.error(`Headers:      `, JSON.stringify(headersObj, null, 2));
    console.error(`Response Body:`, errBody);
    if (errJson) {
      console.error(`GitHub JSON:  `, JSON.stringify(errJson, null, 2));
    }
    console.error("------------------------------");

    const err = new Error(`GitHub API responded with status ${response.status}: ${errBody || response.statusText}`);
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
      const url = `GET https://api.github.com/repos/${owner}/${repo}/installation`;
      console.log("=== GITHUB API REQUEST (JWT/App) ===");
      console.log(`Request URL:        ${url}`);
      console.log("==========================");

      const response = await app.octokit.request('GET /repos/{owner}/{repo}/installation', {
        owner,
        repo
      });
      return response.data.id;
    } catch (err) {
      console.error("FAILED TO FETCH REPO INSTALLATION ID VIA APP OCTOKIT:");
      console.dir(err, { depth: null });
    }
  }

  const data = await githubFetch(`/repos/${owner}/${repo}/installation`, userToken);
  return data.id;
}

/**
 * Posts review findings and overall summary comments back to the GitHub PR as the App bot.
 */
export async function postPullRequestReviewAsApp(installationId, owner, repo, pullNumber, reviewResult) {
  const app = getGitHubApp();
  if (app && app.octokit) {
    try {
      const response = await app.octokit.apps.createInstallationAccessToken({
        installation_id: Number(installationId)
      });
      console.log("Installation token created:", !!response.data?.token);
    } catch (tokenErr) {
      console.error("FAILED TO GENERATE INSTALLATION ACCESS TOKEN via app.octokit:");
      console.dir(tokenErr, { depth: null });
    }
  }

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
    console.error("===== GITHUB REVIEW ERROR =====");
    console.dir(error, { depth: null });
    throw error;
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
  console.log("Installation ID:", numericInstallationId);

  const octokit = await app.getInstallationOctokit(numericInstallationId);
  return octokit;
}
