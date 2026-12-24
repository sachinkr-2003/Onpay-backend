const { getDatabase, saveDatabase } = require('../config/db');
const { generateId } = require('../utils/helpers');

const DEFAULT_APP_SETTINGS = {
  id: 'global',
  freeTransactionLimit: 3,
  monthlyPrice: 99,
  monthlyDurationDays: 30,
  annualPrice: 799,
  annualDurationDays: 365,
  enforcePremiumGate: true,
};

function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, upiPinHash, ...safeUser } = user;
  return safeUser;
}

function findUserById(id) {
  const db = getDatabase();
  return db.users.find((u) => u.id === id) || null;
}

function findUserByEmail(email) {
  const db = getDatabase();
  const normalized = String(email || '').trim().toLowerCase();
  return db.users.find((u) => u.email.toLowerCase() === normalized) || null;
}

function findUserByUpiId(upiId) {
  const db = getDatabase();
  const normalized = String(upiId || '').trim().toLowerCase();
  if (!normalized) return null;

  const exact = db.users.find((u) => String(u.upiId || '').toLowerCase() === normalized);
  if (exact) return exact;

  const [localPart, domainPart] = normalized.split('@');
  if (!localPart) return null;

  const isOnePayDomain = !domainPart || domainPart === 'onepay' || domainPart === 'onpay';
  const localDigits = localPart.replace(/\D/g, '');
  const phone10 = localDigits.length >= 10 ? localDigits.slice(-10) : '';

  return (
    db.users.find((u) => {
      if (isOnePayDomain) {
        const userUpi = String(u.upiId || '').toLowerCase();
        const [uLocal, uDomain] = userUpi.split('@');
        if (uLocal && uLocal === localPart && (!uDomain || uDomain === 'onepay' || uDomain === 'onpay')) {
          return true;
        }
      }
      if (phone10.length === 10 && localDigits.length === localPart.length) {
        const userPhone = String(u.phone || '').replace(/\D/g, '').slice(-10);
        if (userPhone === phone10) return true;
      }
      return false;
    }) || null
  );
}

function findUserByReferralCode(code) {
  const db = getDatabase();
  const normalized = String(code || '').trim().toUpperCase();
  return db.users.find((u) => u.referralCode.toUpperCase() === normalized) || null;
}

function findUserByPhoneOrUpi(identifier) {
  const db = getDatabase();
  const normalized = String(identifier || '').trim().toLowerCase();
  const digits = normalized.replace(/\D/g, '');
  const last10 = digits.length >= 10 ? digits.slice(-10) : '';
  return (
    db.users.find((u) => {
      const userDigits = String(u.phone || '').replace(/\D/g, '');
      const userLast10 = userDigits.length >= 10 ? userDigits.slice(-10) : '';
      return (
        u.email.toLowerCase() === normalized ||
        u.upiId.toLowerCase() === normalized ||
        u.phone.replace(/\s+/g, '') === normalized.replace(/\s+/g, '') ||
        (last10.length === 10 && userLast10 === last10)
      );
    }) || null
  );
}

function createUser(userRecord) {
  const db = getDatabase();
  db.users.push(userRecord);
  saveDatabase();
  return userRecord;
}

function updateUser(userId, updates) {
  const db = getDatabase();
  const user = db.users.find((u) => u.id === userId);
  if (!user) return null;
  Object.assign(user, updates);
  saveDatabase();
  return user;
}

function getAllUsers() {
  const db = getDatabase();
  return db.users.map(sanitizeUser);
}

function saveRefreshToken(record) {
  const db = getDatabase();
  db.refreshTokens.push(record);
  saveDatabase();
  return record;
}

function findRefreshToken(token) {
  const db = getDatabase();
  return db.refreshTokens.find((t) => t.token === token && !t.revoked) || null;
}

function revokeRefreshToken(token) {
  const db = getDatabase();
  const entry = db.refreshTokens.find((t) => t.token === token);
  if (entry) {
    entry.revoked = true;
    entry.revokedAt = new Date().toISOString();
    saveDatabase();
  }
  return entry || null;
}

function savePasswordResetOtp(record) {
  const db = getDatabase();
  db.passwordResetOtps = db.passwordResetOtps.filter((o) => o.email !== record.email);
  db.passwordResetOtps.push(record);
  saveDatabase();
  return record;
}

function findPasswordResetOtp(email, otp) {
  const db = getDatabase();
  const normalized = String(email || '').trim().toLowerCase();
  return (
    db.passwordResetOtps.find(
      (o) =>
        o.email === normalized &&
        o.otp === String(otp) &&
        !o.used &&
        new Date(o.expiresAt).getTime() > Date.now()
    ) || null
  );
}

function markOtpUsed(email, otp) {
  const db = getDatabase();
  const entry = db.passwordResetOtps.find((o) => o.email === email && o.otp === String(otp));
  if (entry) {
    entry.used = true;
    saveDatabase();
  }
}

function findIdempotencyRecord(userId, key) {
  if (!key) return null;
  const db = getDatabase();
  return db.idempotencyKeys.find((k) => k.userId === userId && k.key === key) || null;
}

function saveIdempotencyRecord(userId, key, response) {
  if (!key) return;
  const db = getDatabase();
  db.idempotencyKeys.push({
    userId,
    key,
    response,
    createdAt: new Date().toISOString(),
  });
  saveDatabase();
}

function getUserBanks(userId) {
  const db = getDatabase();
  return db.bankAccounts.filter((b) => b.userId === userId);
}

function findBankById(bankId, userId) {
  const db = getDatabase();
  return db.bankAccounts.find((b) => b.id === bankId && (!userId || b.userId === userId)) || null;
}

function getPrimaryBank(userId) {
  const banks = getUserBanks(userId);
  return banks.find((b) => b.isPrimary) || banks[0] || null;
}

function addBank(bankRecord) {
  const db = getDatabase();
  db.bankAccounts.push(bankRecord);
  saveDatabase();
  return bankRecord;
}

function setPrimaryBank(userId, bankId) {
  const db = getDatabase();
  let found = null;
  for (const bank of db.bankAccounts) {
    if (bank.userId === userId) {
      bank.isPrimary = bank.id === bankId;
      if (bank.isPrimary) found = bank;
    }
  }
  saveDatabase();
  return found;
}

function deleteBank(userId, bankId) {
  const db = getDatabase();
  const index = db.bankAccounts.findIndex((b) => b.id === bankId && b.userId === userId);
  if (index === -1) return null;
  const [removed] = db.bankAccounts.splice(index, 1);
  if (removed.isPrimary) {
    const nextBank = db.bankAccounts.find((b) => b.userId === userId);
    if (nextBank) nextBank.isPrimary = true;
  }
  saveDatabase();
  return removed;
}

function getUserContacts(userId) {
  const db = getDatabase();
  return db.contacts.filter((c) => c.userId === userId);
}

function findContactById(contactId, userId) {
  const db = getDatabase();
  return db.contacts.find((c) => c.id === contactId && c.userId === userId) || null;
}

function addContact(contactRecord) {
  const db = getDatabase();
  db.contacts.push(contactRecord);
  saveDatabase();
  return contactRecord;
}

function updateContact(contactId, userId, updates) {
  const contact = findContactById(contactId, userId);
  if (!contact) return null;
  Object.assign(contact, updates);
  saveDatabase();
  return contact;
}

function deleteContact(contactId, userId) {
  const db = getDatabase();
  const index = db.contacts.findIndex((c) => c.id === contactId && c.userId === userId);
  if (index === -1) return null;
  const [removed] = db.contacts.splice(index, 1);
  saveDatabase();
  return removed;
}

function getUserTransactions(userId) {
  const db = getDatabase();
  return db.transactions.filter((t) => t.userId === userId);
}

function getAllTransactions() {
  const db = getDatabase();
  return db.transactions;
}

function findTransactionById(txId, userId) {
  const db = getDatabase();
  return db.transactions.find((t) => t.id === txId && (!userId || t.userId === userId)) || null;
}

function insertTransaction(txRecord) {
  const db = getDatabase();
  db.transactions.unshift(txRecord);
  saveDatabase();
  return txRecord;
}

function getPaymentRequestsForUser(userId) {
  const db = getDatabase();
  return db.paymentRequests.filter((r) => r.payerId === userId || r.requesterId === userId);
}

function findPaymentRequestById(requestId) {
  const db = getDatabase();
  return db.paymentRequests.find((r) => r.id === requestId) || null;
}

function addPaymentRequest(record) {
  const db = getDatabase();
  db.paymentRequests.unshift(record);
  saveDatabase();
  return record;
}

function getUserNotifications(userId) {
  const db = getDatabase();
  return db.notifications.filter((n) => n.userId === userId);
}

function addNotification(notificationRecord) {
  const db = getDatabase();
  db.notifications.unshift(notificationRecord);
  saveDatabase();
  return notificationRecord;
}

function markNotificationsRead(userId, notificationId = null) {
  const db = getDatabase();
  for (const item of db.notifications) {
    if (item.userId === userId && (!notificationId || item.id === notificationId)) {
      item.isUnread = false;
    }
  }
  saveDatabase();
  return getUserNotifications(userId);
}

function deleteNotification(userId, notificationId) {
  const db = getDatabase();
  const index = db.notifications.findIndex((n) => n.id === notificationId && n.userId === userId);
  if (index === -1) return null;
  const [removed] = db.notifications.splice(index, 1);
  saveDatabase();
  return removed;
}

function getUserRewards(userId) {
  const db = getDatabase();
  return db.rewards.filter((r) => r.userId === userId);
}

function findRewardById(rewardId, userId) {
  const db = getDatabase();
  return db.rewards.find((r) => r.id === rewardId && r.userId === userId) || null;
}

function addReward(rewardRecord) {
  const db = getDatabase();
  db.rewards.unshift(rewardRecord);
  saveDatabase();
  return rewardRecord;
}

function addGiftCardVoucher(voucher) {
  const db = getDatabase();
  db.giftCardVouchers.unshift(voucher);
  saveDatabase();
  return voucher;
}

function getUserGiftCardVouchers(userId) {
  const db = getDatabase();
  return db.giftCardVouchers.filter((v) => v.userId === userId);
}

function addInsurancePolicy(policy) {
  const db = getDatabase();
  db.insurancePolicies.unshift(policy);
  saveDatabase();
  return policy;
}

function getUserInsurancePolicies(userId) {
  const db = getDatabase();
  return db.insurancePolicies.filter((p) => p.userId === userId);
}

function addSupportTicket(ticket) {
  const db = getDatabase();
  db.supportTickets.unshift(ticket);
  saveDatabase();
  return ticket;
}

function findSupportTicketById(ticketId) {
  const db = getDatabase();
  return db.supportTickets.find((t) => t.id === ticketId) || null;
}

function getSupportTickets(userId = null) {
  const db = getDatabase();
  if (!userId) return db.supportTickets;
  return db.supportTickets.filter((t) => t.userId === userId);
}

function addDispute(dispute) {
  const db = getDatabase();
  db.disputes.unshift(dispute);
  saveDatabase();
  return dispute;
}

function findDisputeById(disputeId) {
  const db = getDatabase();
  return db.disputes.find((d) => d.id === disputeId) || null;
}

function getDisputes(userId = null) {
  const db = getDatabase();
  if (!userId) return db.disputes;
  return db.disputes.filter((d) => d.userId === userId);
}

function addAuditLog(entry) {
  const db = getDatabase();
  db.auditLogs.unshift(entry);
  saveDatabase();
  return entry;
}

function getAuditLogs() {
  const db = getDatabase();
  return db.auditLogs;
}

function getAppSettings() {
  const db = getDatabase();
  const current = Array.isArray(db.appSettings) && db.appSettings.length > 0 ? db.appSettings[0] : null;
  return {
    ...DEFAULT_APP_SETTINGS,
    ...(current || {}),
  };
}

function updateAppSettings(updates = {}) {
  const db = getDatabase();
  if (!Array.isArray(db.appSettings)) {
    db.appSettings = [];
  }
  const merged = {
    ...getAppSettings(),
    ...updates,
    id: 'global',
    updatedAt: new Date().toISOString(),
  };
  if (db.appSettings.length === 0) {
    db.appSettings.push(merged);
  } else {
    db.appSettings[0] = merged;
  }
  saveDatabase();
  return merged;
}

function normalizePhoneDigits10(phone = '') {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function hasActivePlus(user) {
  if (!user || !user.isPlusMember) return false;
  if (!user.plusExpiresAt) return true;
  return new Date(user.plusExpiresAt).getTime() > Date.now();
}

function syncUserPlusStatus(user) {
  if (!user) return user;
  if (user.isPlusMember && user.plusExpiresAt && new Date(user.plusExpiresAt).getTime() <= Date.now()) {
    const updated = updateUser(user.id, {
      isPlusMember: false,
      plusPlan: null,
      plusExpiresAt: null,
    });
    addNotification({
      id: generateId('n'),
      userId: user.id,
      title: 'Premium Membership Expired',
      message:
        'Your 1-month OnePay Plus plan has ended. Renew Premium to continue unlimited transactions.',
      timeAgo: 'Just now',
      category: 'system',
      colorHex: '#D98E04',
      isUnread: true,
      createdAt: new Date().toISOString(),
    });
    return updated;
  }
  return user;
}

function getMobileTransactionQuota(user) {
  const syncedUser = syncUserPlusStatus(user);
  const settings = getAppSettings();
  const freeLimit = Math.max(0, Number(settings.freeTransactionLimit ?? 3));
  const db = getDatabase();
  const phone10 = normalizePhoneDigits10(syncedUser?.phone || '');
  const matchingUserIds = new Set([syncedUser?.id].filter(Boolean));

  if (phone10.length === 10) {
    for (const u of db.users) {
      if (normalizePhoneDigits10(u.phone) === phone10) {
        matchingUserIds.add(u.id);
      }
    }
  }

  const usedCount = db.transactions.filter(
    (t) =>
      matchingUserIds.has(t.userId) &&
      t.type !== 'receive' &&
      t.category !== 'membership' &&
      t.category !== 'plus_upgrade'
  ).length;

  const isPlusActive = hasActivePlus(syncedUser);
  const remainingCount = isPlusActive ? null : Math.max(0, freeLimit - usedCount);
  const premiumRequired = Boolean(settings.enforcePremiumGate) && !isPlusActive && usedCount >= freeLimit;

  return {
    phone10,
    freeLimit,
    usedCount,
    remainingCount,
    isPlusActive,
    premiumRequired,
  };
}

module.exports = {
  sanitizeUser,
  findUserById,
  findUserByEmail,
  findUserByUpiId,
  findUserByReferralCode,
  findUserByPhoneOrUpi,
  createUser,
  updateUser,
  getAllUsers,
  saveRefreshToken,
  findRefreshToken,
  revokeRefreshToken,
  savePasswordResetOtp,
  findPasswordResetOtp,
  markOtpUsed,
  findIdempotencyRecord,
  saveIdempotencyRecord,
  getUserBanks,
  findBankById,
  getPrimaryBank,
  addBank,
  setPrimaryBank,
  deleteBank,
  getUserContacts,
  findContactById,
  addContact,
  updateContact,
  deleteContact,
  getUserTransactions,
  getAllTransactions,
  findTransactionById,
  insertTransaction,
  getPaymentRequestsForUser,
  findPaymentRequestById,
  addPaymentRequest,
  getUserNotifications,
  addNotification,
  markNotificationsRead,
  deleteNotification,
  getUserRewards,
  findRewardById,
  addReward,
  addGiftCardVoucher,
  getUserGiftCardVouchers,
  addInsurancePolicy,
  getUserInsurancePolicies,
  addSupportTicket,
  findSupportTicketById,
  getSupportTickets,
  addDispute,
  findDisputeById,
  getDisputes,
  addAuditLog,
  getAuditLogs,
  getAppSettings,
  updateAppSettings,
  hasActivePlus,
  syncUserPlusStatus,
  getMobileTransactionQuota,
};
