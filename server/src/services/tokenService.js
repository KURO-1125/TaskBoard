const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const RefreshToken = require('../models/RefreshToken');

const ACCESS_EXPIRES = process.env.JWT_ACCESS_EXPIRES || '15m';
const REFRESH_EXPIRES_DAYS = parseInt(process.env.JWT_REFRESH_EXPIRES_DAYS, 10) || 7;

function generateAccessToken(userId) {
  return jwt.sign(
    { userId: userId.toString() },
    process.env.JWT_SECRET,
    { expiresIn: ACCESS_EXPIRES }
  );
}

async function generateRefreshToken(userId, ip) {
  const token = crypto.randomBytes(64).toString('hex');
  const expiresAt = new Date(Date.now() + REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000);
  await RefreshToken.create({ token, user: userId, expiresAt, createdByIp: ip });
  return token;
}

async function rotateRefreshToken(oldToken, ip) {
  const existing = await RefreshToken.findOne({ token: oldToken });
  if (!existing) throw Object.assign(new Error('Refresh token not found'), { status: 401 });
  if (existing.revokedAt) {
    // Reuse detected — revoke all tokens for this user
    await RefreshToken.updateMany({ user: existing.user, revokedAt: null }, { revokedAt: new Date(), replacedByToken: 'REVOKED_REUSE' });
    throw Object.assign(new Error('Refresh token reuse detected'), { status: 401 });
  }
  if (new Date() > existing.expiresAt) {
    throw Object.assign(new Error('Refresh token expired'), { status: 401 });
  }
  const newRefresh = await generateRefreshToken(existing.user, ip);
  existing.revokedAt = new Date();
  existing.replacedByToken = newRefresh;
  await existing.save();
  return { userId: existing.user, refreshToken: newRefresh };
}

async function revokeRefreshToken(token) {
  const existing = await RefreshToken.findOne({ token });
  if (!existing || existing.revokedAt) return;
  existing.revokedAt = new Date();
  await existing.save();
}

async function revokeAllUserTokens(userId) {
  await RefreshToken.updateMany(
    { user: userId, revokedAt: null },
    { revokedAt: new Date(), replacedByToken: 'REVOKED_LOGOUT' }
  );
}

module.exports = {
  generateAccessToken,
  generateRefreshToken,
  rotateRefreshToken,
  revokeRefreshToken,
  revokeAllUserTokens
};
