import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import app from '../server.js';
import { signToken } from '../config/jwt.js';
import nock from 'nock';

describe('GitHub Route Integrations', () => {
  const originalEnv = process.env;
  let token;

  beforeEach(() => {
    process.env = { ...originalEnv, NODE_ENV: 'test' };
    token = signToken({ githubId: 8888, login: 'tester', githubToken: 'mock-token' });
  });

  afterEach(() => {
    process.env = originalEnv;
    nock.cleanAll();
  });

  it('GET /api/github/repos returns user repositories', async () => {
    nock('https://api.github.com')
      .get('/user/repos?sort=updated&per_page=100')
      .reply(200, [{ id: 100, name: 'user-repo-1' }]);

    const res = await request(app)
      .get('/api/github/repos')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.repositories[0].name).toBe('user-repo-1');
  });

  it('GET /api/github/repos/:owner/:repo/pulls returns PR list', async () => {
    nock('https://api.github.com')
      .get('/repos/octocat/hello/pulls?state=open')
      .reply(200, [{ number: 1 }]);

    const res = await request(app)
      .get('/api/github/repos/octocat/hello/pulls')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.pulls[0].number).toBe(1);
  });

  it('GET /api/github/repos/:owner/:repo/pulls/:number/diff returns diff text', async () => {
    nock('https://api.github.com', {
      reqheaders: {
        'Accept': 'application/vnd.github.v3.diff'
      }
    })
      .get('/repos/octocat/hello/pulls/1')
      .reply(200, 'diff-patch-content');

    const res = await request(app)
      .get('/api/github/repos/octocat/hello/pulls/1/diff')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.diff).toBe('diff-patch-content');
  });

  it('GET /api/github/repos handles GitHub API failures gracefully', async () => {
    nock('https://api.github.com')
      .get('/user/repos?sort=updated&per_page=100')
      .reply(500, { message: 'Internal Server Error' });

    const res = await request(app)
      .get('/api/github/repos')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(500);
    expect(res.body.error).toContain('GitHub API responded with status 500');
  });
});
