import { verifyToken } from '../config/jwt.js';

/**
 * Middleware that checks for a valid JWT in the Authorization header.
 * Attaches the decoded payload to req.user if verification succeeds.
 */
export function authenticateJWT(req, res, next) {
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Authorization header missing or malformed.' });
  }

  const token = authHeader.split(' ')[1];
  const decoded = verifyToken(token);

  if (!decoded) {
    return res.status(401).json({ error: 'Authentication failed. Invalid or expired token.' });
  }

  // Inject decoded token properties (like user profile and GitHub credentials) into request
  req.user = decoded;
  console.log("req.user decoded from JWT:", {
    login: req.user.login,
    githubId: req.user.githubId,
    hasGithubToken: !!req.user.githubToken,
    githubTokenPrefix: req.user.githubToken ? req.user.githubToken.substring(0, 10) + '...' : 'MISSING'
  });
  next();
}
