const admin = require('../config/firebase-admin');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Activity = require('../models/Activity');
const {
  generateAccessToken,
  generateRefreshToken,
  rotateRefreshToken,
  revokeAllUserTokens
} = require('../services/tokenService');

const getIp = (req) => req.ip || req.socket?.remoteAddress || 'unknown';
// Dev login: creates/returns a user by email without Firebase.
// Only enabled when ALLOW_DEV_LOGIN=true in .env (local development).
exports.devLogin = async (req, res) => {
  try {
    if (process.env.ALLOW_DEV_LOGIN !== 'true') {
      return res.status(404).json({ message: 'Not found' });
    }
    const { email, name } = req.body;
    if (!email || !/\S+@\S+\.\S+/.test(email)) {
      return res.status(400).json({ message: 'A valid email is required' });
    }
    let user = await User.findOne({ email });
    if (!user) {
      user = await User.create({
        email,
        name: name || email.split('@')[0],
        firebaseUid: 'dev-' + email
      });
    }
    const token = generateAccessToken(user._id);
    const refresh = await generateRefreshToken(user._id, getIp(req));
    // Set httpOnly cookies for browsers; also include in body for API clients
    if (req.cookies !== undefined) {
      res.cookie('access_token', token, {
        httpOnly: true, secure: process.env.NODE_ENV === 'production',
        sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
        maxAge: 15 * 60 * 1000
      });
      res.cookie('refresh_token', refresh, {
        httpOnly: true, secure: process.env.NODE_ENV === 'production',
        sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000
      });
    }
    res.json({
      token,
      refreshToken: refresh,
      user: {
        id: user._id.toString(),
        email: user.email,
        name: user.name,
        profilePicture: user.profilePicture
      }
    });
  } catch (error) {
    console.error('Dev login error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// Google OAuth login
exports.googleLogin = async (req, res) => {
  try {
    const { idToken } = req.body;
    if (!admin.firebaseConfigured) {
      return res.status(503).json({
        message: 'Firebase is not configured on this server. Set FIREBASE_* env vars, or use dev login.'
      });
    }
    console.log('Received ID token:', idToken.substring(0, 10) + '...');
    
    if (!idToken) {
      console.error('No ID token provided');
      return res.status(400).json({ message: 'No ID token provided' });
    }

    // Verify Firebase ID token
    try {
      console.log('Firebase Admin SDK initialized:', !!admin.apps.length);
      console.log('Service account details:', {
        projectId: process.env.FIREBASE_PROJECT_ID,
        hasPrivateKey: !!process.env.FIREBASE_PRIVATE_KEY,
        hasClientEmail: !!process.env.FIREBASE_CLIENT_EMAIL
      });

      const decodedToken = await admin.auth().verifyIdToken(idToken);
      console.log('Decoded token:', {
        uid: decodedToken.uid,
        email: decodedToken.email,
        name: decodedToken.name,
        iss: decodedToken.iss,
        aud: decodedToken.aud
      });
      const { email, name, picture, uid } = decodedToken;

      // Find or create user
      let user = await User.findOne({ firebaseUid: uid });
      if (!user) {
        console.log('Creating new user for:', email);
        user = await User.create({
          email,
          name,
          profilePicture: picture,
          firebaseUid: uid
        });
      }

      // Generate JWT token
      const token = generateAccessToken(user._id);
      const refresh = await generateRefreshToken(user._id, getIp(req));

      res.json({
        token,
        refreshToken: refresh,
        user: {
          id: user._id,
          email: user.email,
          name: user.name,
          profilePicture: user.profilePicture
        }
      });
    } catch (firebaseError) {
      console.error('Firebase token verification error:', {
        code: firebaseError.code,
        message: firebaseError.message,
        stack: firebaseError.stack,
        name: firebaseError.name
      });
      return res.status(401).json({ 
        message: 'Invalid Firebase token',
        error: firebaseError.message 
      });
    }
  } catch (error) {
    console.error('Google login error:', {
      message: error.message,
      stack: error.stack,
      name: error.name
    });
    res.status(401).json({ 
      message: 'Authentication failed',
      error: error.message 
    });
  }
};

// Get current user
exports.getCurrentUser = async (req, res) => {
  try {
    const user = await User.findById(req.user.userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({
      id: user._id,
      email: user.email,
      name: user.name,
      profilePicture: user.profilePicture
    });
  } catch (error) {
    console.error('Get current user error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Update user profile
exports.updateProfile = async (req, res) => {
  try {
    const { name, profilePicture } = req.body;
    const user = await User.findByIdAndUpdate(
      req.user.userId,
      { name, profilePicture },
      { new: true }
    );

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({
      id: user._id,
      email: user.email,
      name: user.name,
      profilePicture: user.profilePicture
    });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Refresh access token using a refresh token
exports.refreshToken = async (req, res) => {
  try {
    const { refreshToken: incomingToken } = req.body;
    if (!incomingToken) {
      return res.status(400).json({ message: 'Refresh token required' });
    }
    const { userId, refreshToken: newRefreshToken } = await rotateRefreshToken(incomingToken, getIp(req));
    const user = await User.findById(userId);
    if (!user) return res.status(401).json({ message: 'User not found' });
    const accessToken = generateAccessToken(userId);
    res.json({
      token: accessToken,
      refreshToken: newRefreshToken,
      user: {
        id: user._id.toString(),
        email: user.email,
        name: user.name,
        profilePicture: user.profilePicture
      }
    });
  } catch (error) {
    const status = error.status || 401;
    res.status(status).json({ message: error.message || 'Token refresh failed' });
  }
};

// Logout — revoke all refresh tokens for this user and clear cookies
exports.logout = async (req, res) => {
  try {
    let userId = null;
    // Try Bearer header
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const decoded = require('jsonwebtoken').decode(authHeader.split(' ')[1]);
      if (decoded) userId = decoded.userId;
    }
    // Try cookie
    if (!userId && req.cookies && req.cookies.access_token) {
      const decoded = require('jsonwebtoken').decode(req.cookies.access_token);
      if (decoded) userId = decoded.userId;
    }
    if (userId) await revokeAllUserTokens(userId);
    // Clear cookies
    res.clearCookie('access_token');
    res.clearCookie('refresh_token');
    res.json({ message: 'Logged out successfully' });
  } catch {
    res.clearCookie('access_token');
    res.clearCookie('refresh_token');
    res.json({ message: 'Logged out successfully' });
  }
};