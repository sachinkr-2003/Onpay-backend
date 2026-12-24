const bcrypt = require('bcryptjs');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { flushDatabase } = require('../config/db');
const { getInitials, generateId } = require('../utils/helpers');
const { signAccessToken, generateRefreshToken } = require('./token.service');
const { normalizePhone10 } = require('./bankDiscovery.service');
const {
  sanitizeUser,
  findUserById,
  findUserByEmail,
  findUserByPhoneOrUpi,
  findUserByReferralCode,
  createUser,
  updateUser,
  saveRefreshToken,
  findRefreshToken,
  revokeRefreshToken,
  savePasswordResetOtp,
  findPasswordResetOtp,
  markOtpUsed,
  addNotification,
  addReward,
} = require('../models/store.model');

function issueAuthSession(user) {
  const accessToken = signAccessToken(user);
  const refreshToken = generateRefreshToken();
  const expiresAt = new Date(
    Date.now() + env.refreshTokenDays * 24 * 60 * 60 * 1000
  ).toISOString();

  saveRefreshToken({
    id: generateId('rt'),
    userId: user.id,
    token: refreshToken,
    revoked: false,
    expiresAt,
    createdAt: new Date().toISOString(),
  });

  return {
    token: accessToken,
    accessToken,
    refreshToken,
  };
}

async function registerUser({ name, email, phone, password, upiPin = '1234', referralCode }) {
  if (findUserByEmail(email)) {
    throw new ApiError(409, 'An account with this email already exists');
  }
  const normalizedPhone = normalizePhone10(phone);
  if (normalizedPhone.length === 10 && findUserByPhoneOrUpi(normalizedPhone)) {
    throw new ApiError(409, 'An account with this mobile number already exists');
  }

  let referrer = null;
  if (referralCode) {
    referrer = findUserByReferralCode(referralCode);
    if (!referrer) {
      throw new ApiError(400, 'Invalid referral code');
    }
  }

  const cleanHandle = email.split('@')[0].replace(/[^a-zA-Z0-9.]/g, '').toLowerCase() || 'user';
  const passwordHash = await bcrypt.hash(password, 10);
  const upiPinHash = await bcrypt.hash(String(upiPin), 10);
  const id = generateId('usr');

  const newUser = createUser({
    id,
    name: name.trim(),
    initials: getInitials(name),
    email: email.trim().toLowerCase(),
    phone: phone.trim(),
    upiId: `${cleanHandle}@onepay`,
    referralCode: `ONEPAY${String(Math.floor(100 + Math.random() * 900))}`,
    referredBy: referrer ? referrer.id : null,
    role: 'user',
    passwordHash,
    upiPinHash,
    walletBalance: referrer ? 600.0 : 500.0,
    upiLiteBalance: 0.0,
    isUpiLiteEnabled: true,
    isBalanceHidden: false,
    isDarkMode: false,
    isPlusMember: false,
    plusPlan: null,
    plusExpiresAt: null,
    biometricLock: true,
    paymentAlerts: true,
    promoAlerts: true,
    selectedLanguage: 'English',
    kycStatus: 'pending',
    kycDetails: null,
    isBlocked: false,
    createdAt: new Date().toISOString(),
  });

  addNotification({
    id: generateId('n'),
    userId: id,
    title: 'Welcome to OnePay!',
    message: referrer
      ? 'Account created + ₹100 referral bonus unlocked. Add a bank account when ready.'
      : 'Account created! Link your bank account from Bank Accounts to start bank transfers.',
    timeAgo: 'Just now',
    category: 'system',
    colorHex: '#5F259F',
    isUnread: true,
    createdAt: new Date().toISOString(),
  });

  if (referrer) {
    addReward({
      id: generateId('rwd'),
      userId: referrer.id,
      title: 'Referral Bonus Unlocked!',
      description: `${newUser.name} joined using ${referrer.referralCode}`,
      amount: 100,
      status: 'Unclaimed',
      createdAt: new Date().toISOString(),
    });
    addNotification({
      id: generateId('n'),
      userId: referrer.id,
      title: '₹100 Referral Reward!',
      message: `${newUser.name} joined ONEPAY with your code. Claim your reward!`,
      timeAgo: 'Just now',
      category: 'promo',
      colorHex: '#118E48',
      isUnread: true,
      createdAt: new Date().toISOString(),
    });
  }

  const tokens = issueAuthSession(newUser);
  await flushDatabase();
  return { user: sanitizeUser(newUser), ...tokens };
}

async function loginUser({ identifier, password }) {
  const user = findUserByPhoneOrUpi(identifier);
  if (!user) {
    throw new ApiError(401, 'Invalid credentials');
  }
  if (user.isBlocked) {
    throw new ApiError(403, 'Your account has been suspended');
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    throw new ApiError(401, 'Invalid credentials');
  }

  const tokens = issueAuthSession(user);
  await flushDatabase();
  return { user: sanitizeUser(user), ...tokens };
}

async function refreshAuthSession(refreshToken) {
  const record = findRefreshToken(refreshToken);
  if (!record || new Date(record.expiresAt).getTime() <= Date.now()) {
    throw new ApiError(401, 'Invalid or expired refresh token');
  }
  const user = findUserById(record.userId);
  if (!user || user.isBlocked) {
    throw new ApiError(401, 'User unavailable or blocked');
  }

  revokeRefreshToken(refreshToken);
  const tokens = issueAuthSession(user);
  return { user: sanitizeUser(user), ...tokens };
}

function logoutSession(refreshToken) {
  if (refreshToken) {
    revokeRefreshToken(refreshToken);
  }
  return true;
}

async function requestPasswordReset(email) {
  const user = findUserByEmail(email);
  if (!user) {
    throw new ApiError(404, 'No user found with this email');
  }
  const otp = String(Math.floor(100000 + Math.random() * 900000));
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  savePasswordResetOtp({
    email: user.email,
    otp,
    used: false,
    expiresAt,
  });

  return {
    email: user.email,
    expiresInMinutes: 10,
    demoOtp: otp,
  };
}

async function resetPasswordWithOtp({ email, otp, newPassword }) {
  const normalized = String(email || '').trim().toLowerCase();
  const otpRecord = findPasswordResetOtp(normalized, otp);
  if (!otpRecord) {
    throw new ApiError(400, 'Invalid or expired OTP');
  }

  const user = findUserByEmail(normalized);
  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  const passwordHash = await bcrypt.hash(String(newPassword), 10);
  updateUser(user.id, { passwordHash });
  markOtpUsed(normalized, otp);
  return true;
}

async function changeAccountPassword(user, { currentPassword, newPassword }) {
  const isMatch = await bcrypt.compare(String(currentPassword || ''), user.passwordHash);
  if (!isMatch) {
    throw new ApiError(400, 'Current password is incorrect');
  }
  const passwordHash = await bcrypt.hash(String(newPassword), 10);
  updateUser(user.id, { passwordHash });
  return true;
}

async function verifyUpiPin(user, pin) {
  const valid = await bcrypt.compare(String(pin || ''), user.upiPinHash);
  if (!valid) {
    throw new ApiError(400, 'Incorrect UPI PIN');
  }
  return true;
}

module.exports = {
  registerUser,
  loginUser,
  refreshAuthSession,
  logoutSession,
  requestPasswordReset,
  resetPasswordWithOtp,
  changeAccountPassword,
  verifyUpiPin,
};
