const jwt = require('jsonwebtoken');

const isProd = process.env.NODE_ENV === 'production' || !!process.env.RENDER;
if (isProd && !process.env.JWT_SECRET) {
  console.error('JWT_SECRET environment variable set karna zaroori hai');
  process.exit(1);
}
const SECRET = process.env.JWT_SECRET || 'local-dev-secret';

function sign(user) {
  return jwt.sign({ id: user.id, role: user.role, name: user.name }, SECRET, { expiresIn: '7d' });
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Pehle login karein' });
  try {
    req.user = jwt.verify(token, SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Session expire ho gaya, dobara login karein' });
  }
}

function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Sirf admin ke liye' });
    next();
  });
}

module.exports = { sign, requireAuth, requireAdmin };
