const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendResponse } = require('../utils/ApiResponse');
const { resetDatabase, saveDatabase } = require('../config/db');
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
  const users = getAllUsers().filter((u) => u.role === 'user');
  const transactions = getAllTransactions();
  const tickets = getSupportTickets();
  const disputes = getDisputes();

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
    },
    'Admin overview stats fetched'
  );
});

const listUsers = asyncHandler(async (req, res) => {
  let users = getAllUsers();
  const { role, blocked, kycStatus, search, page, limit } = req.query;

  if (role) users = users.filter((u) => u.role === String(role));
  if (blocked !== undefined) users = users.filter((u) => String(u.isBlocked) === String(blocked));
  if (kycStatus) users = users.filter((u) => u.kycStatus === String(kycStatus));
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
  listAllTransactions,
  listAllTickets,
  updateSupportTicket,
  listAllDisputes,
  resolveDispute,
  broadcastNotification,
  listAuditLogs,
  resetDemoData,
};
