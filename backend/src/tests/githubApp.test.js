import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { getGitHubApp } from '../config/githubApp.js';
import fs from 'fs';

vi.mock('fs');
vi.mock('@octokit/app', () => {
  return {
    App: class MockApp {
      constructor(opts) {
        this.appId = opts.appId;
      }
    }
  };
});

describe('GitHub App Config Validator', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  it('should return null if App ID or Private Key Path is missing', () => {
    delete process.env.GITHUB_APP_ID;
    const app = getGitHubApp();
    expect(app).toBeNull();
  });

  it('should return null if private key file does not exist', () => {
    process.env.GITHUB_APP_ID = '12345';
    process.env.GITHUB_PRIVATE_KEY_PATH = './missing-key.pem';
    vi.spyOn(fs, 'existsSync').mockReturnValue(false);

    const app = getGitHubApp();
    expect(app).toBeNull();
  });
});
