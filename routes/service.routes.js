const express = require('express');
const {
  getServiceCatalog,
  getRechargePlans,
  mobileRecharge,
  getBillProviders,
  fetchBillDetails,
  payBill,
  getGiftCardCatalog,
  purchaseGiftCard,
  listMyGiftCards,
  getInsuranceCatalog,
  purchaseInsurance,
  listMyInsurancePolicies,
  getPlusPlans,
  activatePlusMembership,
  listRewards,
  claimReward,
  createSupportTicket,
  listMySupportTickets,
  getAboutInfo,
} = require('../controllers/service.controller');
const { authenticate } = require('../middlewares/auth.middleware');
const validate = require('../middlewares/validate.middleware');
const {
  validateRecharge,
  validateBillPayment,
} = require('../validators/service.validator');

const router = express.Router();

// Public catalog & meta routes
router.get('/catalog', getServiceCatalog);
router.get('/recharge/plans', getRechargePlans);
router.get('/bills/providers', getBillProviders);
router.get('/gift-cards', getGiftCardCatalog);
router.get('/insurance/plans', getInsuranceCatalog);
router.get('/about', getAboutInfo);

// Protected service routes
router.use(authenticate);

router.post('/recharge', validate(validateRecharge), mobileRecharge);
router.post('/bills/fetch', fetchBillDetails);
router.post('/bills/pay', validate(validateBillPayment), payBill);
router.post('/bills', validate(validateBillPayment), payBill);

router.get('/gift-cards/my-vouchers', listMyGiftCards);
router.post('/gift-cards/purchase', purchaseGiftCard);
router.post('/gift-cards', purchaseGiftCard);

router.get('/insurance/policies', listMyInsurancePolicies);
router.post('/insurance/purchase', purchaseInsurance);

router.get('/plus/plans', getPlusPlans);
router.post('/plus/activate', activatePlusMembership);

router.get('/rewards', listRewards);
router.post('/rewards/:rewardId/claim', claimReward);

router.post('/support', createSupportTicket);
router.get('/support', listMySupportTickets);

module.exports = router;
