import jwt from 'jsonwebtoken';

/**
 * Signs a payload to generate a JWT token.
 * Payload normally includes user's GitHub ID, username, avatar, and GitHub user token.
 */
export function signToken(payload) {
  const secret = process.env.JWT_SECRET || 'dev_jwt_secret_token_key_12345';
  return jwt.sign(payload, secret, {
    expiresIn: '7d' // Token expires in 7 days
  });
}

/**
 * Verifies a JWT token. Returns decoded payload if valid, otherwise null.
 */
export function verifyToken(token) {
  const secret = process.env.JWT_SECRET || 'dev_jwt_secret_token_key_12345';
  try {
    return jwt.verify(token, secret);
  } catch (error) {
    return null;
  }
}
