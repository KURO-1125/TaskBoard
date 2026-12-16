const rateLimit = require('express-rate-limit');

const handler = (req, res) =>
  res.status(429).json({ message: 'Too many requests, please try again later.' });

// Strict limiter for auth endpoints (login, token refresh)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler,
  skip: () => process.env.NODE_ENV === 'test'
});

// General API limiter — applied to every API route
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,       // 1 minute
  max: parseInt(process.env.API_RATE_LIMIT, 10) || 300,
  standardHeaders: true,
  legacyHeaders: false,
  handler,
  skip: () => process.env.NODE_ENV === 'test'
});

// Write limiter — POST/PUT/PATCH/DELETE (tighter)
const writeLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: parseInt(process.env.WRITE_RATE_LIMIT, 10) || 100,
  standardHeaders: true,
  legacyHeaders: false,
  handler,
  skip: (req) => req.method === 'GET' || req.method === 'HEAD' || process.env.NODE_ENV === 'test'
});

module.exports = { authLimiter, apiLimiter, writeLimiter };
