const express = require('express');
const {
  getDashboardState,
  updateProfile,
  updatePreferences,
  changeUpiPin,
  getMyQrPayload,
  getReferralSummary,
  getKycStatus,
  submitKyc,
} = require('../controllers/user.controller');
const { authenticate } = require('../middlewares/auth.middleware');

const router = express.Router();

router.use(authenticate);

router.get('/dashboard', getDashboardState);
router.patch('/profile', updateProfile);
router.patch('/preferences', updatePreferences);
router.patch('/upi-pin', changeUpiPin);
router.get('/qr', getMyQrPayload);
router.get('/referral', getReferralSummary);
router.get('/kyc', getKycStatus);
router.post('/kyc', submitKyc);

module.exports = router;
