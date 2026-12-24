const express = require('express');
const {
  listTransactions,
  getTransactionSummary,
  getTransactionDetail,
  sendMoney,
  receiveMoney,
  scanAndPay,
  listPaymentRequests,
  createPaymentRequest,
  respondToPaymentRequest,
  raiseTransactionDispute,
} = require('../controllers/transaction.controller');
const { authenticate } = require('../middlewares/auth.middleware');
const validate = require('../middlewares/validate.middleware');
const {
  validateSendMoney,
  validateReceiveMoney,
  validateScanPay,
  validateMoneyRequest,
} = require('../validators/transaction.validator');

const router = express.Router();

router.use(authenticate);

router.get('/', listTransactions);
router.get('/summary', getTransactionSummary);
router.get('/requests', listPaymentRequests);
router.post('/requests', validate(validateMoneyRequest), createPaymentRequest);
router.post('/requests/:requestId/respond', respondToPaymentRequest);
router.post('/send', validate(validateSendMoney), sendMoney);
router.post('/receive', validate(validateReceiveMoney), receiveMoney);
router.post('/scan-pay', validate(validateScanPay), scanAndPay);
router.get('/:transactionId', getTransactionDetail);
router.post('/:transactionId/dispute', raiseTransactionDispute);

module.exports = router;
