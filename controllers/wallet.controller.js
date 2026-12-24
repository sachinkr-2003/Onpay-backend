const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendResponse } = require('../utils/ApiResponse');
const { saveDatabase } = require('../config/db');
const {
  generateTransactionId,
  formatOnPayDate,
  roundAmount,
} = require('../utils/helpers');
const {
  getPrimaryBank,
  updateUser,
  insertTransaction,
} = require('../models/store.model');

const getWalletSummary = asyncHandler(async (req, res) => {
  return sendResponse(
    res,
    200,
    {
      walletBalance: req.user.walletBalance,
      upiLiteBalance: req.user.upiLiteBalance,
      isUpiLiteEnabled: req.user.isUpiLiteEnabled,
      upiLiteMaxLimit: 2000,
      upiLitePinlessMaxPerTx: 500,
    },
    'Wallet summary fetched'
  );
});

const addMoneyToWallet = asyncHandler(async (req, res) => {
  const amount = roundAmount(req.body.amount);
  const primaryBank = getPrimaryBank(req.user.id);
  if (!primaryBank) {
    throw new ApiError(400, 'Link a bank account before adding money');
  }
  if (primaryBank.balance < amount) {
    throw new ApiError(400, `Insufficient balance in ${primaryBank.bankName}`);
  }

  primaryBank.balance = roundAmount(primaryBank.balance - amount);
  const newWalletBalance = roundAmount(req.user.walletBalance + amount);
  updateUser(req.user.id, { walletBalance: newWalletBalance });
  saveDatabase();

  const tx = insertTransaction({
    id: generateTransactionId(),
    userId: req.user.id,
    title: 'Added to Wallet',
    dateTime: formatOnPayDate(),
    amount,
    type: 'receive',
    category: 'wallet',
    partyName: `${primaryBank.bankName} •••• ${primaryBank.accountLast4}`,
    upiId: req.user.upiId,
    status: 'Success',
    paymentMethod: `${primaryBank.bankName} •••• ${primaryBank.accountLast4}`,
    utrNumber: String(Math.floor(100000000000 + Math.random() * 900000000000)),
    note: 'Wallet top-up',
    createdAt: new Date().toISOString(),
  });

  return sendResponse(
    res,
    200,
    {
      walletBalance: newWalletBalance,
      bankBalance: primaryBank.balance,
      transaction: tx,
    },
    'Money added to wallet successfully'
  );
});

const withdrawFromWallet = asyncHandler(async (req, res) => {
  const amount = roundAmount(req.body.amount);
  if (req.user.walletBalance < amount) {
    throw new ApiError(400, 'Insufficient wallet balance');
  }
  const primaryBank = getPrimaryBank(req.user.id);
  if (!primaryBank) {
    throw new ApiError(400, 'Link a bank account to withdraw');
  }

  const newWalletBalance = roundAmount(req.user.walletBalance - amount);
  primaryBank.balance = roundAmount(primaryBank.balance + amount);
  updateUser(req.user.id, { walletBalance: newWalletBalance });
  saveDatabase();

  const tx = insertTransaction({
    id: generateTransactionId(),
    userId: req.user.id,
    title: 'Withdrawn to Bank',
    dateTime: formatOnPayDate(),
    amount,
    type: 'send',
    category: 'wallet',
    partyName: `${primaryBank.bankName} •••• ${primaryBank.accountLast4}`,
    upiId: req.user.upiId,
    status: 'Success',
    paymentMethod: 'ONEPAY Wallet',
    utrNumber: String(Math.floor(100000000000 + Math.random() * 900000000000)),
    note: 'Wallet to bank transfer',
    createdAt: new Date().toISOString(),
  });

  return sendResponse(
    res,
    200,
    {
      walletBalance: newWalletBalance,
      bankBalance: primaryBank.balance,
      transaction: tx,
    },
    'Wallet balance withdrawn to primary bank'
  );
});

const topUpUpiLite = asyncHandler(async (req, res) => {
  const amount = roundAmount(req.body.amount);
  if (!req.user.isUpiLiteEnabled) {
    throw new ApiError(400, 'Enable UPI Lite first');
  }
  if (req.user.upiLiteBalance + amount > 2000) {
    throw new ApiError(400, 'UPI Lite maximum balance limit is ₹2,000');
  }

  const primaryBank = getPrimaryBank(req.user.id);
  if (!primaryBank) {
    throw new ApiError(400, 'Link a bank account first');
  }
  if (primaryBank.balance < amount) {
    throw new ApiError(400, `Insufficient balance in ${primaryBank.bankName}`);
  }

  primaryBank.balance = roundAmount(primaryBank.balance - amount);
  const newUpiLiteBalance = roundAmount(req.user.upiLiteBalance + amount);
  updateUser(req.user.id, { upiLiteBalance: newUpiLiteBalance });
  saveDatabase();

  return sendResponse(
    res,
    200,
    {
      upiLiteBalance: newUpiLiteBalance,
      bankBalance: primaryBank.balance,
    },
    'UPI Lite topped up successfully'
  );
});

const toggleUpiLite = asyncHandler(async (req, res) => {
  const enabled = Boolean(req.body.enabled);
  const updated = updateUser(req.user.id, { isUpiLiteEnabled: enabled });
  return sendResponse(
    res,
    200,
    { isUpiLiteEnabled: updated.isUpiLiteEnabled },
    `UPI Lite ${enabled ? 'enabled' : 'disabled'}`
  );
});

module.exports = {
  getWalletSummary,
  addMoneyToWallet,
  withdrawFromWallet,
  topUpUpiLite,
  toggleUpiLite,
};
