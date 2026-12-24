const express = require('express');
const { getDbStatus } = require('../config/db');
const authRoutes = require('./auth.routes');
const userRoutes = require('./user.routes');
const bankRoutes = require('./bank.routes');
const walletRoutes = require('./wallet.routes');
const transactionRoutes = require('./transaction.routes');
const contactRoutes = require('./contact.routes');
const notificationRoutes = require('./notification.routes');
const serviceRoutes = require('./service.routes');
const adminRoutes = require('./admin.routes');

const router = express.Router();

router.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    status: 'OK',
    service: 'ONEPAY Backend API',
    database: getDbStatus(),
    timestamp: new Date().toISOString(),
  });
});

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/banks', bankRoutes);
router.use('/wallet', walletRoutes);
router.use('/transactions', transactionRoutes);
router.use('/contacts', contactRoutes);
router.use('/notifications', notificationRoutes);
router.use('/services', serviceRoutes);
router.use('/admin', adminRoutes);

module.exports = router;
