import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import app from '../server.js';
import { signToken } from '../config/jwt.js';
import nock from 'nock';

// Mock GitHub App configuration to return a simulated Octokit app instance
vi.mock('../config/githubApp.js', () => {
  return {
    getGitHubApp: () => ({
      getInstallationOctokit: () => ({
        request: vi.fn().mockResolvedValue({ status: 201 })
      })
    })
  };
});

describe('Reviews Endpoint Integrations', () => {
  const originalEnv = process.env;
  let token;

  beforeEach(() => {
    process.env = { ...originalEnv, NODE_ENV: 'test' };
    delete process.env.GEMINI_API_KEY;
    token = signToken({ githubId: 8888, login: 'tester', githubToken: 'mock-user-token' });
  });

  afterEach(() => {
    process.env = originalEnv;
    nock.cleanAll();
  });

  it('POST /api/reviews/repos/:owner/:repo/pulls/:number returns 401 if unauthenticated', async () => {
    const response = await request(app).post('/api/reviews/repos/octocat/hello-world/pulls/1');
    expect(response.status).toBe(401);
  });

  it('POST /api/reviews/repos/:owner/:repo/pulls/:number triggers AI review successfully', async () => {
    // Mock GitHub API call for getting the PR diff
    nock('https://api.github.com')
      .get('/repos/octocat/hello-world/pulls/1')
      .reply(200, 'diff --git a/index.js b/index.js\n+console.log("hello");');

    const response = await request(app)
      .post('/api/reviews/repos/octocat/hello-world/pulls/1')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.qualityScore).toBe(82); // returns mock review fallback
    expect(response.body.reviews).toBeDefined();
  });

  it('POST /api/reviews/repos/:owner/:repo/pulls/:number returns 400 if diff is empty', async () => {
    nock('https://api.github.com')
      .get('/repos/octocat/hello-world/pulls/1')
      .reply(200, '');

    const response = await request(app)
      .post('/api/reviews/repos/octocat/hello-world/pulls/1')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(400);
    expect(response.body.error).toContain('No code changes found');
  });

  it('POST /api/reviews/repos/:owner/:repo/pulls/:number/publish posts comments to GitHub', async () => {
    // Mock GitHub API call to get repository installation ID
    nock('https://api.github.com')
      .get('/repos/octocat/hello-world/installation')
      .reply(200, { id: 77777 });

    const reviewResult = {
      summary: 'Excellent code',
      qualityScore: 95,
      reviews: [
        { file: 'index.js', line: 5, severity: 'info', title: 'Nice clean syntax', description: 'Looks good!' }
      ]
    };

    const response = await request(app)
      .post('/api/reviews/repos/octocat/hello-world/pulls/1/publish')
      .set('Authorization', `Bearer ${token}`)
      .send({ reviewResult });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.message).toContain('posted to your GitHub Pull Request');
  });

  it('POST /api/reviews/repos/:owner/:repo/pulls/:number/publish returns 400 if installation resolution fails', async () => {
    nock('https://api.github.com')
      .get('/repos/octocat/hello-world/installation')
      .reply(404, { message: 'Not Found' });

    const reviewResult = {
      summary: 'Excellent code',
      qualityScore: 95,
      reviews: []
    };

    const response = await request(app)
      .post('/api/reviews/repos/octocat/hello-world/pulls/1/publish')
      .set('Authorization', `Bearer ${token}`)
      .send({ reviewResult });

    expect(response.status).toBe(400);
    expect(response.body.error).toContain('The GitHub App is not installed on this repository');
  });
});
