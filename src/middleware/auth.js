const jwt = require('jsonwebtoken');
const config = require('../config');

// Reads "Authorization: Bearer <token>" and attaches the user to the request.
function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  try {
    const payload = jwt.verify(token, config.jwtSecret);
    req.user = { id: payload.sub, role: payload.role, email: payload.email };
    return next();
  } catch {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
}

// Allows the request through only for administrators.
function requireAdmin(req, res, next) {
  if (req.user.role === 'admin') {
    return next();
  }
  return res.status(403).json({ message: 'Administrator access required' });
}

module.exports = { authenticate, requireAdmin };
