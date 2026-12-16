const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { authLimiter } = require('../middleware/rateLimiter');
const auth = require('../middleware/auth');
const {
  googleLogin,
  getCurrentUser,
  updateProfile,
  devLogin,
  refreshToken,
  logout
} = require('../controllers/auth');

// Public (rate-limited) routes
router.post('/google', authLimiter, googleLogin);
router.post('/dev-login', authLimiter,
  body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
  validate,
  devLogin
);
router.post('/refresh', authLimiter, refreshToken);
router.post('/logout', logout);

// Protected routes
router.get('/me', auth, getCurrentUser);
router.put('/profile', auth,
  body('name').optional().trim().isLength({ min: 1, max: 100 }).withMessage('Name must be 1-100 characters'),
  validate,
  updateProfile
);

module.exports = router;
