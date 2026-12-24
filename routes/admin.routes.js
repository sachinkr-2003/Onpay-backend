const express = require('express');
const {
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
} = require('../controllers/admin.controller');
const { authenticate, authorizeRoles } = require('../middlewares/auth.middleware');

const router = express.Router();

router.use(authenticate, authorizeRoles('admin'));

router.get('/stats', getAdminStats);
router.get('/users', listUsers);
router.get('/users/:userId', getUserDetail);
router.patch('/users/:userId/toggle-block', toggleUserBlock);
router.patch('/users/:userId/kyc', updateUserKycStatus);
router.patch('/users/:userId/plus', updateUserPlusMembership);
router.get('/premium/settings', getPremiumSettings);
router.patch('/premium/settings', updatePremiumSettings);
router.get('/transactions', listAllTransactions);
router.get('/tickets', listAllTickets);
router.patch('/tickets/:ticketId', updateSupportTicket);
router.get('/disputes', listAllDisputes);
router.patch('/disputes/:disputeId', resolveDispute);
router.post('/notifications/broadcast', broadcastNotification);
router.get('/audit-logs', listAuditLogs);
router.post('/reset', resetDemoData);

module.exports = router;
