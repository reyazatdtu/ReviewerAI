import { describe, it, expect, afterEach } from 'vitest';
import {
  fetchUserRepos,
  fetchRepoPulls,
  fetchPullRequestDiff,
  fetchRepoInstallationId
} from '../services/github.js';
import nock from 'nock';

describe('GitHub Services API queries', () => {
  afterEach(() => {
    nock.cleanAll();
  });

  it('fetchUserRepos queries GET /user/repos directly', async () => {
    nock('https://api.github.com')
      .get('/user/repos?sort=updated&per_page=100')
      .reply(200, [{ id: 101, name: 'my-user-repo' }]);

    const repos = await fetchUserRepos('token');
    expect(repos).toHaveLength(1);
    expect(repos[0].name).toBe('my-user-repo');
  });

  it('fetchRepoPulls queries correct endpoint', async () => {
    nock('https://api.github.com')
      .get('/repos/octocat/hello/pulls?state=open')
      .reply(200, [{ number: 1 }]);

    const pulls = await fetchRepoPulls('token', 'octocat', 'hello');
    expect(pulls).toHaveLength(1);
    expect(pulls[0].number).toBe(1);
  });

  it('fetchPullRequestDiff queries correct endpoint with Accept headers', async () => {
    nock('https://api.github.com', {
      reqheaders: {
        'Accept': 'application/vnd.github.v3.diff'
      }
    })
      .get('/repos/octocat/hello/pulls/1')
      .reply(200, 'diff-text');

    const diff = await fetchPullRequestDiff('token', 'octocat', 'hello', 1);
    expect(diff).toBe('diff-text');
  });

  it('fetchRepoInstallationId queries correct endpoint', async () => {
    nock('https://api.github.com')
      .get('/repos/octocat/hello/installation')
      .reply(200, { id: 12345 });

    const id = await fetchRepoInstallationId('token', 'octocat', 'hello');
    expect(id).toBe(12345);
  });
});
