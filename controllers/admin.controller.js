const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendResponse } = require('../utils/ApiResponse');
const { resetDatabase, saveDatabase, flushDatabase } = require('../config/db');
const { generateId, paginate, roundAmount } = require('../utils/helpers');
const {
  getAllUsers,
  getAllTransactions,
  getSupportTickets,
  findSupportTicketById,
  getDisputes,
  findDisputeById,
  findUserById,
  getUserBanks,
  getUserTransactions,
  getPrimaryBank,
  updateUser,
  sanitizeUser,
  addNotification,
  addAuditLog,
  getAuditLogs,
  getAppSettings,
  updateAppSettings,
  syncUserPlusStatus,
  getMobileTransactionQuota,
} = require('../models/store.model');

function logAdminAction(adminUser, action, targetId, metadata = {}) {
  addAuditLog({
    id: generateId('AUD'),
    adminId: adminUser.id,
    adminEmail: adminUser.email,
    action,
    targetId,
    metadata,
    createdAt: new Date().toISOString(),
  });
}

const getAdminStats = asyncHandler(async (req, res) => {
  const rawUsers = getAllUsers().filter((u) => u.role === 'user');
  const users = rawUsers.map((u) => sanitizeUser(syncUserPlusStatus(u)));
  const transactions = getAllTransactions();
  const tickets = getSupportTickets();
  const disputes = getDisputes();
  const settings = getAppSettings();

  const totalVolume = roundAmount(
    transactions.reduce((sum, tx) => sum + Number(tx.amount || 0), 0)
  );
  const volumeByCategory = {};
  for (const tx of transactions) {
    const key = tx.category || tx.type || 'other';
    volumeByCategory[key] = roundAmount((volumeByCategory[key] || 0) + Number(tx.amount || 0));
  }

  return sendResponse(
    res,
    200,
    {
      totalUsers: users.length,
      blockedUsers: users.filter((u) => u.isBlocked).length,
      plusMembers: users.filter((u) => u.isPlusMember).length,
      kycPending: users.filter((u) => u.kycStatus === 'submitted' || u.kycStatus === 'pending').length,
      kycVerified: users.filter((u) => u.kycStatus === 'verified').length,
      totalTransactions: transactions.length,
      totalTransactionVolume: totalVolume,
      volumeByCategory,
      openTickets: tickets.filter((t) => t.status !== 'Resolved').length,
      openDisputes: disputes.filter((d) => d.status === 'Open').length,
      premiumSettings: settings,
    },
    'Admin overview stats fetched'
  );
});

function enrichAdminUser(user) {
  const synced = syncUserPlusStatus(user) || user;
  const quota = getMobileTransactionQuota(synced);
  return {
    ...sanitizeUser(synced),
    freeTxUsed: quota.usedCount,
    freeTxLimit: quota.freeLimit,
    freeTxRemaining: quota.remainingCount,
    premiumRequired: quota.premiumRequired,
  };
}

const listUsers = asyncHandler(async (req, res) => {
  let users = getAllUsers().map(enrichAdminUser);
  const { role, blocked, kycStatus, plus, search, page, limit } = req.query;

  if (role) users = users.filter((u) => u.role === String(role));
  if (blocked !== undefined) users = users.filter((u) => String(u.isBlocked) === String(blocked));
  if (kycStatus) users = users.filter((u) => u.kycStatus === String(kycStatus));
  if (plus !== undefined) users = users.filter((u) => String(Boolean(u.isPlusMember)) === String(plus));
  if (search) {
    const q = String(search).toLowerCase();
    users = users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.upiId.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q)
    );
  }

  if (page || limit) {
    return sendResponse(res, 200, paginate(users, page, limit), 'Users list fetched');
  }
  return sendResponse(res, 200, users, 'Users list fetched');
});

const getUserDetail = asyncHandler(async (req, res) => {
  const user = findUserById(req.params.userId);
  if (!user) {
    throw new ApiError(404, 'User not found');
  }
  return sendResponse(
    res,
    200,
    {
      user: sanitizeUser(user),
      banks: getUserBanks(user.id),
      recentTransactions: getUserTransactions(user.id).slice(0, 10),
    },
    'User detail fetched'
  );
});

const toggleUserBlock = asyncHandler(async (req, res) => {
  const user = findUserById(req.params.userId);
  if (!user) {
    throw new ApiError(404, 'User not found');
  }
  if (user.role === 'admin') {
    throw new ApiError(400, 'Cannot block an admin user');
  }
  const updated = updateUser(user.id, { isBlocked: !user.isBlocked });
  logAdminAction(req.user, updated.isBlocked ? 'USER_BLOCKED' : 'USER_UNBLOCKED', user.id);
  return sendResponse(
    res,
    200,
    sanitizeUser(updated),
    `User ${updated.isBlocked ? 'blocked' : 'unblocked'}`
  );
});

const updateUserKycStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!['verified', 'rejected'].includes(status)) {
    throw new ApiError(400, 'status must be verified or rejected');
  }
  const user = findUserById(req.params.userId);
  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  const kycDetails = user.kycDetails || {};
  if (status === 'verified') {
    kycDetails.verifiedAt = new Date().toISOString();
  }
  const updated = updateUser(user.id, { kycStatus: status, kycDetails });
  logAdminAction(req.user, `KYC_${status.toUpperCase()}`, user.id);

  addNotification({
    id: generateId('n'),
    userId: user.id,
    title: `KYC ${status === 'verified' ? 'Approved' : 'Rejected'}`,
    message:
      status === 'verified'
        ? 'Your KYC verification is complete. Full ONEPAY limits unlocked!'
        : 'Your KYC verification was rejected. Please re-submit valid documents.',
    timeAgo: 'Just now',
    category: 'system',
    colorHex: status === 'verified' ? '#118E48' : '#D98E04',
    isUnread: true,
    createdAt: new Date().toISOString(),
  });

  return sendResponse(res, 200, sanitizeUser(updated), `User KYC marked as ${status}`);
});

const updateUserPlusMembership = asyncHandler(async (req, res) => {
  const user = findUserById(req.params.userId);
  if (!user) {
    throw new ApiError(404, 'User not found');
  }
  if (user.role === 'admin') {
    throw new ApiError(400, 'Cannot modify membership on an admin account');
  }

  const {
    isPlusMember,
    planId = 'monthly',
    durationDays,
    extend = false,
  } = req.body || {};

  if (typeof isPlusMember !== 'boolean') {
    throw new ApiError(400, 'isPlusMember (boolean) is required');
  }

  if (!isPlusMember) {
    const updated = updateUser(user.id, {
      isPlusMember: false,
      plusPlan: null,
      plusExpiresAt: null,
    });
    logAdminAction(req.user, 'PLUS_REVOKED', user.id);
    addNotification({
      id: generateId('n'),
      userId: user.id,
      title: 'OnePay Plus Revoked',
      message: 'Your OnePay Plus membership has ended. Standard ₹1,00,000 daily UPI limit applies.',
      timeAgo: 'Just now',
      category: 'system',
      colorHex: '#D98E04',
      isUnread: true,
      createdAt: new Date().toISOString(),
    });
    return sendResponse(
      res,
      200,
      sanitizeUser(updated),
      `${user.name}'s OnePay Plus membership revoked`
    );
  }

  const settings = getAppSettings();
  const normalizedPlan = planId === 'annual' ? 'annual' : 'monthly';
  const defaultDays =
    normalizedPlan === 'annual'
      ? Number(settings.annualDurationDays ?? 365)
      : Number(settings.monthlyDurationDays ?? 30);
  const days =
    durationDays !== undefined && Number.isFinite(Number(durationDays))
      ? Math.min(3650, Math.max(1, Math.round(Number(durationDays))))
      : defaultDays;

  const existingValidMs =
    extend && user.isPlusMember && user.plusExpiresAt
      ? Math.max(Date.now(), new Date(user.plusExpiresAt).getTime())
      : Date.now();
  const plusExpiresAt = new Date(existingValidMs + days * 24 * 60 * 60 * 1000).toISOString();

  const updated = updateUser(user.id, {
    isPlusMember: true,
    plusPlan: normalizedPlan,
    plusExpiresAt,
  });

  const actionName = extend && user.isPlusMember ? 'PLUS_EXTENDED' : 'PLUS_GRANTED';
  logAdminAction(req.user, actionName, user.id, {
    planId: normalizedPlan,
    durationDays: days,
    plusExpiresAt,
  });

  addNotification({
    id: generateId('n'),
    userId: user.id,
    title: 'OnePay Plus Activated!',
    message: `Admin activated your ${normalizedPlan === 'annual' ? 'Annual' : 'Monthly'} OnePay Plus plan (${days} days) with ₹2,00,000 daily UPI limit.`,
    timeAgo: 'Just now',
    category: 'promo',
    colorHex: '#5F259F',
    isUnread: true,
    createdAt: new Date().toISOString(),
  });

  await flushDatabase();
  return sendResponse(
    res,
    200,
    enrichAdminUser(updated),
    `${user.name} updated to OnePay Plus (${normalizedPlan}, ${days} days)`
  );
});

const getPremiumSettings = asyncHandler(async (req, res) => {
  const settings = getAppSettings();
  const customers = getAllUsers()
    .filter((u) => u.role === 'user')
    .map(enrichAdminUser);

  return sendResponse(
    res,
    200,
    {
      settings,
      summary: {
        totalCustomers: customers.length,
        activePlusCount: customers.filter((u) => u.isPlusMember).length,
        blockedByQuotaCount: customers.filter((u) => u.premiumRequired).length,
      },
    },
    'Premium settings fetched'
  );
});

const updatePremiumSettings = asyncHandler(async (req, res) => {
  const {
    freeTransactionLimit,
    monthlyPrice,
    monthlyDurationDays,
    annualPrice,
    annualDurationDays,
    enforcePremiumGate,
  } = req.body;

  const updates = {};
  if (freeTransactionLimit !== undefined) {
    const val = Math.round(Number(freeTransactionLimit));
    if (!Number.isFinite(val) || val < 0 || val > 500) {
      throw new ApiError(400, 'freeTransactionLimit must be between 0 and 500');
    }
    updates.freeTransactionLimit = val;
  }
  if (monthlyPrice !== undefined) {
    const val = roundAmount(monthlyPrice);
    if (!Number.isFinite(val) || val <= 0 || val > 50000) {
      throw new ApiError(400, 'monthlyPrice must be greater than 0');
    }
    updates.monthlyPrice = val;
  }
  if (monthlyDurationDays !== undefined) {
    const val = Math.round(Number(monthlyDurationDays));
    if (!Number.isFinite(val) || val < 1 || val > 365) {
      throw new ApiError(400, 'monthlyDurationDays must be between 1 and 365');
    }
    updates.monthlyDurationDays = val;
  }
  if (annualPrice !== undefined) {
    const val = roundAmount(annualPrice);
    if (!Number.isFinite(val) || val <= 0 || val > 100000) {
      throw new ApiError(400, 'annualPrice must be greater than 0');
    }
    updates.annualPrice = val;
  }
  if (annualDurationDays !== undefined) {
    const val = Math.round(Number(annualDurationDays));
    if (!Number.isFinite(val) || val < 1 || val > 3650) {
      throw new ApiError(400, 'annualDurationDays must be between 1 and 3650');
    }
    updates.annualDurationDays = val;
  }
  if (enforcePremiumGate !== undefined) {
    updates.enforcePremiumGate = Boolean(enforcePremiumGate);
  }

  const saved = updateAppSettings(updates);
  logAdminAction(req.user, 'PREMIUM_SETTINGS_UPDATED', 'global', updates);
  await flushDatabase();
  return sendResponse(res, 200, saved, 'Premium settings updated successfully');
});

const listAllTransactions = asyncHandler(async (req, res) => {
  let transactions = getAllTransactions();
  const { type, category, userId, search, page, limit } = req.query;

  if (type) transactions = transactions.filter((t) => t.type === String(type));
  if (category) transactions = transactions.filter((t) => t.category === String(category));
  if (userId) transactions = transactions.filter((t) => t.userId === String(userId));
  if (search) {
    const q = String(search).toLowerCase();
    transactions = transactions.filter(
      (t) =>
        t.id.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        t.partyName.toLowerCase().includes(q) ||
        t.upiId.toLowerCase().includes(q)
    );
  }

  if (page || limit) {
    return sendResponse(res, 200, paginate(transactions, page, limit), 'All transactions fetched');
  }
  return sendResponse(res, 200, transactions, 'All transactions fetched');
});

const listAllTickets = asyncHandler(async (req, res) => {
  const tickets = getSupportTickets();
  return sendResponse(res, 200, tickets, 'Support tickets fetched');
});

const updateSupportTicket = asyncHandler(async (req, res) => {
  const ticket = findSupportTicketById(req.params.ticketId);
  if (!ticket) {
    throw new ApiError(404, 'Support ticket not found');
  }
  const { status, adminReply } = req.body;
  if (status && ['Open', 'In Progress', 'Resolved'].includes(status)) {
    ticket.status = status;
  }
  if (adminReply !== undefined) {
    ticket.adminReply = String(adminReply).trim();
  }
  ticket.updatedAt = new Date().toISOString();
  saveDatabase();
  logAdminAction(req.user, 'TICKET_UPDATED', ticket.id, { status: ticket.status });

  return sendResponse(res, 200, ticket, 'Support ticket updated');
});

const listAllDisputes = asyncHandler(async (req, res) => {
  const disputes = getDisputes();
  return sendResponse(res, 200, disputes, 'Disputes fetched');
});

const resolveDispute = asyncHandler(async (req, res) => {
  const dispute = findDisputeById(req.params.disputeId);
  if (!dispute) {
    throw new ApiError(404, 'Dispute not found');
  }
  const { status, resolutionNote = '', refund = false } = req.body;
  if (!['Resolved', 'Rejected'].includes(status)) {
    throw new ApiError(400, 'status must be Resolved or Rejected');
  }

  if (status === 'Resolved' && refund && dispute.status !== 'Resolved') {
    const primaryBank = getPrimaryBank(dispute.userId);
    if (primaryBank) {
      primaryBank.balance = roundAmount(primaryBank.balance + Number(dispute.amount));
    }
  }

  dispute.status = status;
  dispute.resolutionNote = String(resolutionNote).trim();
  dispute.resolvedAt = new Date().toISOString();
  saveDatabase();
  logAdminAction(req.user, 'DISPUTE_UPDATED', dispute.id, { status, refund: Boolean(refund) });

  return sendResponse(res, 200, dispute, `Dispute ${status.toLowerCase()}`);
});

const broadcastNotification = asyncHandler(async (req, res) => {
  const { title, message, category = 'promo', userId = null } = req.body;
  if (!title || !message) {
    throw new ApiError(400, 'title and message are required');
  }

  const targets = userId
    ? [findUserById(userId)].filter(Boolean)
    : getAllUsers().filter((u) => u.role === 'user');

  for (const user of targets) {
    addNotification({
      id: generateId('n'),
      userId: user.id,
      title: String(title).trim(),
      message: String(message).trim(),
      timeAgo: 'Just now',
      category,
      colorHex: category === 'promo' ? '#4718B8' : '#118E48',
      isUnread: true,
      createdAt: new Date().toISOString(),
    });
  }

  logAdminAction(req.user, 'NOTIFICATION_BROADCAST', userId || 'ALL_USERS', {
    count: targets.length,
  });

  return sendResponse(
    res,
    201,
    { deliveredCount: targets.length },
    `Notification sent to ${targets.length} user(s)`
  );
});

const listAuditLogs = asyncHandler(async (req, res) => {
  const logs = getAuditLogs();
  return sendResponse(res, 200, logs, 'Admin audit logs fetched');
});

const resetDemoData = asyncHandler(async (req, res) => {
  await resetDatabase();
  return sendResponse(res, 200, null, 'Database reset to initial ONEPAY seed data');
});

module.exports = {
  getAdminStats,
  listUsers,
  getUserDetail,
  toggleUserBlock,
  updateUserKycStatus,
  updateUserPlusMembership,
  getPremiumSettings,
  updatePremiumSettings,
  listAllTransactions,
  listAllTickets,
  updateSupportTicket,
  listAllDisputes,
  resolveDispute,
  broadcastNotification,
  listAuditLogs,
  resetDemoData,
};
