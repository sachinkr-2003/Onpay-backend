const bcrypt = require('bcryptjs');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendResponse } = require('../utils/ApiResponse');
const { getInitials, maskDocumentNumber } = require('../utils/helpers');
const {
  sanitizeUser,
  updateUser,
  getPrimaryBank,
  getUserBanks,
  getUserContacts,
  getUserTransactions,
  getUserNotifications,
  getUserRewards,
  getAllUsers,
  getAppSettings,
  syncUserPlusStatus,
  getMobileTransactionQuota,
} = require('../models/store.model');
const { getDailyTransferTotal, getDailyUpiLimit } = require('../services/payment.service');

const getDashboardState = asyncHandler(async (req, res) => {
  const activeUser = syncUserPlusStatus(req.user);
  const primaryBank = getPrimaryBank(activeUser.id);
  const banks = getUserBanks(activeUser.id);
  const contacts = getUserContacts(activeUser.id);
  const transactions = getUserTransactions(activeUser.id);
  const notifications = getUserNotifications(activeUser.id);
  const dailyLimitUsed = getDailyTransferTotal(activeUser.id);
  const dailyLimitMax = getDailyUpiLimit(activeUser);
  const settings = getAppSettings();
  const quota = getMobileTransactionQuota(activeUser);

  return sendResponse(
    res,
    200,
    {
      user: sanitizeUser(activeUser),
      primaryBank,
      banksCount: banks.length,
      totalBankBalance: primaryBank ? primaryBank.balance : 0,
      walletBalance: activeUser.walletBalance,
      upiLiteBalance: activeUser.upiLiteBalance,
      unreadNotifications: notifications.filter((n) => n.isUnread).length,
      recentContacts: contacts.filter((c) => c.isRecent).slice(0, 4),
      recentTransactions: transactions.slice(0, 5),
      limits: {
        dailyUsed: dailyLimitUsed,
        dailyMax: dailyLimitMax,
        dailyRemaining: Math.max(0, dailyLimitMax - dailyLimitUsed),
        freeTxLimit: quota.freeLimit,
        freeTxUsed: quota.usedCount,
        freeTxRemaining: quota.remainingCount,
        enforcePremiumGate: settings.enforcePremiumGate,
        premiumRequired: quota.premiumRequired,
      },
      plusConfig: {
        monthlyPrice: settings.monthlyPrice,
        monthlyDurationDays: settings.monthlyDurationDays,
        annualPrice: settings.annualPrice,
        annualDurationDays: settings.annualDurationDays,
        freeTransactionLimit: settings.freeTransactionLimit,
        enforcePremiumGate: settings.enforcePremiumGate,
      },
    },
    'User dashboard state fetched'
  );
});

const updateProfile = asyncHandler(async (req, res) => {
  const updates = {};
  if (req.body.name) {
    updates.name = String(req.body.name).trim();
    updates.initials = getInitials(updates.name);
  }
  if (req.body.phone) {
    updates.phone = String(req.body.phone).trim();
  }
  if (req.body.selectedLanguage) {
    updates.selectedLanguage = String(req.body.selectedLanguage).trim();
  }

  const updated = updateUser(req.user.id, updates);
  return sendResponse(res, 200, sanitizeUser(updated), 'Profile updated');
});

const updatePreferences = asyncHandler(async (req, res) => {
  const allowedBooleans = [
    'isBalanceHidden',
    'isDarkMode',
    'biometricLock',
    'paymentAlerts',
    'promoAlerts',
    'isUpiLiteEnabled',
  ];
  const updates = {};
  for (const key of allowedBooleans) {
    if (typeof req.body[key] === 'boolean') {
      updates[key] = req.body[key];
    }
  }
  if (typeof req.body.selectedLanguage === 'string' && req.body.selectedLanguage.trim()) {
    updates.selectedLanguage = req.body.selectedLanguage.trim();
  }

  const updated = updateUser(req.user.id, updates);
  return sendResponse(res, 200, sanitizeUser(updated), 'Preferences updated');
});

const changeUpiPin = asyncHandler(async (req, res) => {
  const { currentPin, newPin } = req.body;
  if (!/^\d{4,6}$/.test(String(newPin || ''))) {
    throw new ApiError(400, 'newPin must be 4 to 6 digits');
  }

  const valid = await bcrypt.compare(String(currentPin || ''), req.user.upiPinHash);
  if (!valid) {
    throw new ApiError(400, 'Current UPI PIN is incorrect');
  }

  const upiPinHash = await bcrypt.hash(String(newPin), 10);
  updateUser(req.user.id, { upiPinHash });
  return sendResponse(res, 200, null, 'UPI PIN updated successfully');
});

const getMyQrPayload = asyncHandler(async (req, res) => {
  const amount = req.query.amount ? Number(req.query.amount) : null;
  const params = new URLSearchParams({
    pa: req.user.upiId,
    pn: req.user.name,
    cu: 'INR',
  });
  if (amount && Number.isFinite(amount) && amount > 0) {
    params.set('am', String(amount));
  }
  if (req.query.note) {
    params.set('tn', String(req.query.note).trim());
  }

  return sendResponse(
    res,
    200,
    {
      upiId: req.user.upiId,
      name: req.user.name,
      qrUri: `upi://pay?${params.toString()}`,
    },
    'UPI QR payload generated'
  );
});

const getReferralSummary = asyncHandler(async (req, res) => {
  const referredUsers = getAllUsers().filter((u) => u.referredBy === req.user.id);
  const referralRewards = getUserRewards(req.user.id).filter((r) =>
    r.title.toLowerCase().includes('referral')
  );
  const totalEarned = referralRewards.reduce((sum, r) => sum + Number(r.amount || 0), 0);

  return sendResponse(
    res,
    200,
    {
      referralCode: req.user.referralCode,
      rewardPerReferral: 100,
      totalReferrals: referredUsers.length,
      totalEarned,
      referredUsers: referredUsers.map((u) => ({
        id: u.id,
        name: u.name,
        joinedAt: u.createdAt,
      })),
    },
    'Referral summary fetched'
  );
});

const getKycStatus = asyncHandler(async (req, res) => {
  return sendResponse(
    res,
    200,
    {
      kycStatus: req.user.kycStatus || 'pending',
      kycDetails: req.user.kycDetails || null,
    },
    'KYC status fetched'
  );
});

const submitKyc = asyncHandler(async (req, res) => {
  const { panNumber, aadhaarNumber } = req.body;
  if (!panNumber || !/^[A-Za-z]{5}\d{4}[A-Za-z]$/.test(String(panNumber).trim())) {
    throw new ApiError(400, 'Valid 10-character PAN number is required (e.g. ABCDE1234F)');
  }
  if (!aadhaarNumber || !/^\d{12}$/.test(String(aadhaarNumber).replace(/\s+/g, ''))) {
    throw new ApiError(400, 'Valid 12-digit Aadhaar number is required');
  }

  const cleanAadhaar = String(aadhaarNumber).replace(/\s+/g, '');
  const updated = updateUser(req.user.id, {
    kycStatus: 'submitted',
    kycDetails: {
      panMasked: maskDocumentNumber(String(panNumber).toUpperCase(), 4),
      aadhaarMasked: maskDocumentNumber(cleanAadhaar, 4),
      submittedAt: new Date().toISOString(),
      verifiedAt: null,
    },
  });

  return sendResponse(
    res,
    200,
    {
      kycStatus: updated.kycStatus,
      kycDetails: updated.kycDetails,
    },
    'KYC submitted for verification'
  );
});

module.exports = {
  getDashboardState,
  updateProfile,
  updatePreferences,
  changeUpiPin,
  getMyQrPayload,
  getReferralSummary,
  getKycStatus,
  submitKyc,
};
