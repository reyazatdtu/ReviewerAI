import { describe, it, expect } from 'vitest';
import { signToken, verifyToken } from '../config/jwt.js';

describe('JWT Utilities', () => {
  it('should sign a valid token containing user credentials', () => {
    const payload = { githubId: 12345, login: 'coder' };
    const token = signToken(payload);
    expect(token).toBeDefined();
    expect(typeof token).toBe('string');
  });

  it('should verify a valid token and decode payloads correctly', () => {
    const payload = { githubId: 12345, login: 'coder' };
    const token = signToken(payload);
    const decoded = verifyToken(token);
    expect(decoded).toBeDefined();
    expect(decoded.login).toBe('coder');
    expect(decoded.githubId).toBe(12345);
  });

  it('should return null for expired or invalid tokens', () => {
    const decoded = verifyToken('invalid-unreadable-token-string');
    expect(decoded).toBeNull();
  });
});
