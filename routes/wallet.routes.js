const express = require('express');
const {
  getWalletSummary,
  addMoneyToWallet,
  withdrawFromWallet,
  topUpUpiLite,
  toggleUpiLite,
} = require('../controllers/wallet.controller');
const { authenticate } = require('../middlewares/auth.middleware');
const validate = require('../middlewares/validate.middleware');
const { validateAmountBody } = require('../validators/wallet.validator');

const router = express.Router();

router.use(authenticate);

router.get('/', getWalletSummary);
router.post('/add-money', validate(validateAmountBody), addMoneyToWallet);
router.post('/withdraw', validate(validateAmountBody), withdrawFromWallet);
router.post('/upi-lite/top-up', validate(validateAmountBody), topUpUpiLite);
router.patch('/upi-lite/toggle', toggleUpiLite);

module.exports = router;
