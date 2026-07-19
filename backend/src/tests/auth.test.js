import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import app from '../server.js';
import { signToken } from '../config/jwt.js';
import nock from 'nock';

describe('Auth Endpoint Integrations', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv, NODE_ENV: 'test', GITHUB_CLIENT_ID: 'mock-client' };
  });

  afterEach(() => {
    process.env = originalEnv;
    nock.cleanAll();
  });

  it('GET /api/auth/github redirects to GitHub OAuth screen', async () => {
    const response = await request(app).get('/api/auth/github');
    expect(response.status).toBe(302);
    expect(response.header.location).toContain('https://github.com/login/oauth/authorize');
  });

  it('GET /api/auth/github/callback handles code exchange and redirects with token', async () => {
    // 1. Mock OAuth token response
    nock('https://github.com')
      .post('/login/oauth/access_token')
      .reply(200, { access_token: 'mock-user-access-token-12345' });

    // 2. Mock GitHub user profile response
    nock('https://api.github.com')
      .get('/user')
      .reply(200, {
        id: 9999,
        login: 'oauth-developer',
        name: 'OAuth Developer',
        avatar_url: 'https://avatars.githubusercontent.com/u/9999?v=4'
      });

    const response = await request(app)
      .get('/api/auth/github/callback?code=mock-auth-code');

    expect(response.status).toBe(302);
    expect(response.header.location).toContain('/auth/callback?token=');
  });

  it('GET /api/auth/profile returns 401 Unauthorized if no JWT is passed', async () => {
    const response = await request(app).get('/api/auth/profile');
    expect(response.status).toBe(401);
  });

  it('GET /api/auth/profile returns user details if a valid JWT is provided', async () => {
    const payload = { githubId: 8888, login: 'tester', name: 'Software Tester' };
    const token = signToken(payload);

    const response = await request(app)
      .get('/api/auth/profile')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.user.login).toBe('tester');
    expect(response.body.user.githubId).toBe(8888);
  });
});
