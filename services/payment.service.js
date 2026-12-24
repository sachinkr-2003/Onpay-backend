const ApiError = require('../utils/ApiError');
const { saveDatabase, flushDatabase } = require('../config/db');
const {
  generateTransactionId,
  generateId,
  formatOnPayDate,
  roundAmount,
} = require('../utils/helpers');
const {
  findBankById,
  getPrimaryBank,
  findUserByUpiId,
  getUserTransactions,
  insertTransaction,
  addNotification,
  addReward,
  updateUser,
  findIdempotencyRecord,
  saveIdempotencyRecord,
  getAppSettings,
  syncUserPlusStatus,
  getMobileTransactionQuota,
  hasActivePlus,
} = require('../models/store.model');
const { verifyUpiPin } = require('./auth.service');

function getDailyTransferTotal(userId) {
  const today = new Date().toISOString().slice(0, 10);
  return getUserTransactions(userId)
    .filter((tx) => tx.type !== 'receive' && String(tx.createdAt || '').startsWith(today))
    .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
}

function getDailyUpiLimit(user) {
  return hasActivePlus(user) ? 200000 : 100000;
}

function parseUpiQrPayload(qrData = '') {
  const raw = String(qrData).trim();
  if (!raw) {
    throw new ApiError(400, 'QR payload cannot be empty');
  }

  if (raw.toLowerCase().startsWith('upi://pay')) {
    const queryIndex = raw.indexOf('?');
    const params = new URLSearchParams(queryIndex >= 0 ? raw.slice(queryIndex + 1) : '');
    const upiId = params.get('pa');
    const partyName = params.get('pn') || 'Merchant';
    const amountParam = params.get('am');
    const note = params.get('tn') || '';

    if (!upiId || !upiId.includes('@')) {
      throw new ApiError(400, 'Invalid UPI QR: missing payee VPA (pa)');
    }

    return {
      upiId: upiId.trim().toLowerCase(),
      partyName: partyName.trim(),
      amount: amountParam ? Number(amountParam) : null,
      note: note.trim(),
    };
  }

  if (raw.includes('@')) {
    return {
      upiId: raw.toLowerCase(),
      partyName: raw.split('@')[0],
      amount: null,
      note: '',
    };
  }

  throw new ApiError(400, 'Unsupported QR code format');
}

async function executePayment({
  user,
  amount,
  type = 'send',
  category = 'transfer',
  title,
  partyName,
  upiId,
  bankId,
  pin,
  note = '',
  useWallet = false,
  useUpiLite = false,
  idempotencyKey = null,
  awardCashback = false,
}) {
  if (idempotencyKey) {
    const existing = findIdempotencyRecord(user.id, idempotencyKey);
    if (existing) {
      return existing.response;
    }
  }

  const activeUser = syncUserPlusStatus(user);
  const numericAmount = roundAmount(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    throw new ApiError(400, 'Amount must be greater than zero');
  }

  const isMembershipPayment =
    category === 'membership' ||
    category === 'plus_upgrade' ||
    String(upiId || '').trim().toLowerCase() === 'plus@onepay';

  if (type !== 'receive' && !isMembershipPayment) {
    const quota = getMobileTransactionQuota(activeUser);
    const settings = getAppSettings();
    if (quota.premiumRequired) {
      throw new ApiError(
        402,
        `Free limit of ${quota.freeLimit} transactions used for this mobile number. Activate 1-month Premium (₹${settings.monthlyPrice}) to continue.`
      );
    }

    const dailyUsed = getDailyTransferTotal(activeUser.id);
    const dailyLimit = getDailyUpiLimit(activeUser);
    if (dailyUsed + numericAmount > dailyLimit) {
      throw new ApiError(
        400,
        `Daily transfer limit of ₹${dailyLimit} exceeded. Used today: ₹${dailyUsed}`
      );
    }
  }

  let paymentMethod = 'ONEPAY Wallet';
  const primaryBank = bankId ? findBankById(bankId, user.id) : getPrimaryBank(user.id);

  if (type !== 'receive') {
    if (useUpiLite) {
      if (!user.isUpiLiteEnabled) {
        throw new ApiError(400, 'UPI Lite is currently disabled');
      }
      if (numericAmount > 500) {
        throw new ApiError(400, 'UPI Lite supports pin-less payments up to ₹500');
      }
      if (user.upiLiteBalance < numericAmount) {
        throw new ApiError(400, 'Insufficient UPI Lite balance');
      }
      updateUser(user.id, {
        upiLiteBalance: roundAmount(user.upiLiteBalance - numericAmount),
      });
      paymentMethod = 'UPI Lite';
    } else if (useWallet) {
      if (user.walletBalance < numericAmount) {
        throw new ApiError(400, 'Insufficient wallet balance');
      }
      updateUser(user.id, {
        walletBalance: roundAmount(user.walletBalance - numericAmount),
      });
      paymentMethod = 'ONEPAY Wallet';
    } else {
      await verifyUpiPin(user, pin);
      if (!primaryBank) {
        throw new ApiError(400, 'No linked bank account found');
      }
      if (primaryBank.balance < numericAmount) {
        throw new ApiError(400, `Insufficient balance in ${primaryBank.bankName}`);
      }
      primaryBank.balance = roundAmount(primaryBank.balance - numericAmount);
      saveDatabase();
      paymentMethod = `${primaryBank.bankName} •••• ${primaryBank.accountLast4}`;
    }
  } else {
    if (!primaryBank) {
      throw new ApiError(400, 'No linked bank account found');
    }
    primaryBank.balance = roundAmount(primaryBank.balance + numericAmount);
    saveDatabase();
    paymentMethod = `${primaryBank.bankName} •••• ${primaryBank.accountLast4}`;
  }

  const utrNumber = String(Math.floor(100000000000 + Math.random() * 900000000000));
  const tx = insertTransaction({
    id: generateTransactionId(),
    userId: user.id,
    title: title || (type === 'receive' ? `Received from ${partyName}` : `Sent to ${partyName}`),
    dateTime: formatOnPayDate(),
    amount: numericAmount,
    type,
    category,
    partyName,
    upiId: upiId || 'merchant@onepay',
    status: 'Success',
    bankId: !useWallet && !useUpiLite && primaryBank ? primaryBank.id : null,
    paymentMethod,
    utrNumber,
    note,
    createdAt: new Date().toISOString(),
  });

  // Internal P2P settlement if recipient is an ONEPAY user
  if (type === 'send' && upiId) {
    const recipient = findUserByUpiId(upiId);
    if (recipient && recipient.id !== user.id) {
      const recipientBank = getPrimaryBank(recipient.id);
      if (recipientBank) {
        recipientBank.balance = roundAmount(recipientBank.balance + numericAmount);
        saveDatabase();
      } else {
        updateUser(recipient.id, {
          walletBalance: roundAmount(recipient.walletBalance + numericAmount),
        });
      }

      insertTransaction({
        id: generateTransactionId(),
        userId: recipient.id,
        title: `Received from ${user.name}`,
        dateTime: formatOnPayDate(),
        amount: numericAmount,
        type: 'receive',
        category: 'transfer',
        partyName: user.name,
        upiId: user.upiId,
        status: 'Success',
        bankId: recipientBank ? recipientBank.id : null,
        paymentMethod: recipientBank
          ? `${recipientBank.bankName} •••• ${recipientBank.accountLast4}`
          : 'ONEPAY Wallet',
        utrNumber,
        note,
        createdAt: new Date().toISOString(),
      });

      if (recipient.paymentAlerts) {
        addNotification({
          id: generateId('n'),
          userId: recipient.id,
          title: `₹${numericAmount} Received from ${user.name}`,
          message: `Credited to your ${recipientBank ? recipientBank.bankName : 'ONEPAY Wallet'} via UPI.`,
          timeAgo: 'Just now',
          category: 'payment',
          colorHex: '#118E48',
          isUnread: true,
          createdAt: new Date().toISOString(),
        });
      }
    }
  }

  let cashbackReward = null;
  if (awardCashback && user.isPlusMember && numericAmount >= 50) {
    const cashbackAmount = roundAmount(Math.min(100, numericAmount * 0.02));
    if (cashbackAmount > 0) {
      cashbackReward = addReward({
        id: generateId('rwd'),
        userId: user.id,
        title: 'OnePay Plus 2% Cashback',
        description: `Cashback for ${tx.title}`,
        amount: cashbackAmount,
        status: 'Unclaimed',
        createdAt: new Date().toISOString(),
      });
    }
  }

  if (user.paymentAlerts) {
    addNotification({
      id: generateId('n'),
      userId: user.id,
      title: type === 'receive' ? `₹${numericAmount} Received` : `₹${numericAmount} Paid`,
      message: `${tx.title} via ${paymentMethod}.`,
      timeAgo: 'Just now',
      category: 'payment',
      colorHex: type === 'receive' ? '#118E48' : '#4718B8',
      isUnread: true,
      createdAt: new Date().toISOString(),
    });
  }

  const responsePayload = {
    transaction: tx,
    balance: primaryBank ? primaryBank.balance : 0,
    walletBalance: user.walletBalance,
    upiLiteBalance: user.upiLiteBalance,
    cashbackReward,
  };

  if (idempotencyKey) {
    saveIdempotencyRecord(user.id, idempotencyKey, responsePayload);
  }

  await flushDatabase();
  return responsePayload;
}

module.exports = {
  executePayment,
  parseUpiQrPayload,
  getDailyTransferTotal,
  getDailyUpiLimit,
};
