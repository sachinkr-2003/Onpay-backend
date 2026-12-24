const express = require('express');
const {
  listSupportedBanks,
  discoverByPhone,
  syncBanksByPhone,
  listBanks,
  createBank,
  makePrimaryBank,
  checkBankBalance,
  removeBank,
} = require('../controllers/bank.controller');
const { authenticate } = require('../middlewares/auth.middleware');
const validate = require('../middlewares/validate.middleware');
const { validateAddBank } = require('../validators/bank.validator');

const router = express.Router();

router.get('/supported', listSupportedBanks);
router.get('/discover', discoverByPhone);

router.use(authenticate);

router.post('/sync-by-phone', syncBanksByPhone);
router.get('/', listBanks);
router.post('/', validate(validateAddBank), createBank);
router.patch('/:bankId/primary', makePrimaryBank);
router.post('/:bankId/balance', checkBankBalance);
router.delete('/:bankId', removeBank);

module.exports = router;
