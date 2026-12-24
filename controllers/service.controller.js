const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendResponse } = require('../utils/ApiResponse');
const { saveDatabase, flushDatabase } = require('../config/db');
const { generateId, roundAmount } = require('../utils/helpers');
const { executePayment } = require('../services/payment.service');
const {
  RECHARGE_OPERATORS,
  RECHARGE_CIRCLES,
  RECHARGE_PLANS,
  BILL_PROVIDERS,
  GIFT_CARD_BRANDS,
  INSURANCE_PLANS,
  PLUS_PLANS,
  SERVICE_CATALOG,
} = require('../services/catalog.service');
const {
  updateUser,
  getPrimaryBank,
  addGiftCardVoucher,
  getUserGiftCardVouchers,
  addInsurancePolicy,
  getUserInsurancePolicies,
  getUserRewards,
  findRewardById,
  addSupportTicket,
  getSupportTickets,
  getAppSettings,
  syncUserPlusStatus,
  getMobileTransactionQuota,
} = require('../models/store.model');

const getServiceCatalog = asyncHandler(async (req, res) => {
  return sendResponse(res, 200, SERVICE_CATALOG, 'Services catalog fetched');
});

const getRechargePlans = asyncHandler(async (req, res) => {
  const { operator, tab } = req.query;
  let plans = RECHARGE_PLANS;
  if (tab && tab !== 'Popular') {
    plans = plans.filter((p) => p.category.toLowerCase() === String(tab).toLowerCase());
  }
  return sendResponse(
    res,
    200,
    {
      selectedOperator: operator || 'Jio',
      operators: RECHARGE_OPERATORS,
      circles: RECHARGE_CIRCLES,
      plans,
    },
    'Recharge plans fetched'
  );
});

const mobileRecharge = asyncHandler(async (req, res) => {
  const { mobileNumber, operator, circle = 'Delhi NCR', amount, pin, useWallet, useUpiLite } = req.body;
  const result = await executePayment({
    user: req.user,
    amount,
    type: 'recharge',
    category: 'recharge',
    title: `Mobile Recharge (${mobileNumber})`,
    partyName: `${operator} Prepaid`,
    upiId: 'recharge@onepay',
    pin,
    note: `${operator} • ${circle}`,
    useWallet: Boolean(useWallet),
    useUpiLite: Boolean(useUpiLite),
    awardCashback: true,
  });
  return sendResponse(res, 201, result, 'Mobile recharge successful');
});

const getBillProviders = asyncHandler(async (req, res) => {
  const category = String(req.query.category || '').toLowerCase();
  if (category) {
    const config = BILL_PROVIDERS[category];
    if (!config) {
      throw new ApiError(404, 'Unknown bill category');
    }
    return sendResponse(res, 200, { category, ...config }, 'Bill providers fetched');
  }
  return sendResponse(res, 200, BILL_PROVIDERS, 'All bill providers fetched');
});

const fetchBillDetails = asyncHandler(async (req, res) => {
  const { category = 'electricity', billerName, consumerNumber } = req.body;
  if (!billerName || !consumerNumber) {
    throw new ApiError(400, 'billerName and consumerNumber are required');
  }
  const catConfig = BILL_PROVIDERS[String(category).toLowerCase()];
  const amountDue = catConfig ? catConfig.sampleAmount : 650;
  const dueDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  return sendResponse(
    res,
    200,
    {
      billNumber: `BILL-${Math.floor(100000 + Math.random() * 900000)}`,
      category,
      billerName,
      consumerNumber,
      consumerName: req.user.name,
      amountDue,
      dueDate,
      status: 'Unpaid',
    },
    'Bill fetched successfully'
  );
});

const payBill = asyncHandler(async (req, res) => {
  const { category = 'Utility', billerName, consumerNumber, amount, pin, useWallet } = req.body;
  const result = await executePayment({
    user: req.user,
    amount,
    type: 'send',
    category: 'bill_payment',
    title: `${category} Bill (${consumerNumber})`,
    partyName: billerName,
    upiId: 'bills@onepay',
    pin,
    note: `Consumer: ${consumerNumber}`,
    useWallet: Boolean(useWallet),
    awardCashback: true,
  });
  return sendResponse(res, 201, result, 'Bill payment successful');
});

const getGiftCardCatalog = asyncHandler(async (req, res) => {
  return sendResponse(res, 200, GIFT_CARD_BRANDS, 'Gift card brands fetched');
});

const purchaseGiftCard = asyncHandler(async (req, res) => {
  const { brand, amount, pin, useWallet } = req.body;
  if (!brand || !amount) {
    throw new ApiError(400, 'brand and amount are required');
  }
  const result = await executePayment({
    user: req.user,
    amount,
    type: 'send',
    category: 'gift_card',
    title: `${brand} Gift Card`,
    partyName: `${brand} Voucher`,
    upiId: 'giftcards@onepay',
    pin,
    useWallet: Boolean(useWallet),
    awardCashback: true,
  });

  const voucher = addGiftCardVoucher({
    id: generateId('GFT'),
    userId: req.user.id,
    brand,
    amount: roundAmount(amount),
    voucherCode: `ONPY-${Math.random().toString(36).substring(2, 8).toUpperCase()}`,
    pinCode: String(Math.floor(100000 + Math.random() * 900000)),
    transactionId: result.transaction.id,
    status: 'Active',
    purchasedAt: new Date().toISOString(),
  });

  return sendResponse(res, 201, { ...result, voucher }, 'Gift card purchased successfully');
});

const listMyGiftCards = asyncHandler(async (req, res) => {
  const vouchers = getUserGiftCardVouchers(req.user.id);
  return sendResponse(res, 200, vouchers, 'Purchased gift cards fetched');
});

const getInsuranceCatalog = asyncHandler(async (req, res) => {
  return sendResponse(res, 200, INSURANCE_PLANS, 'Insurance plans fetched');
});

const purchaseInsurance = asyncHandler(async (req, res) => {
  const { planId, nomineeName = 'Family Member', registrationOrMemberId = '', pin, useWallet } = req.body;
  const plan = INSURANCE_PLANS.find((p) => p.id === planId);
  if (!plan) {
    throw new ApiError(404, 'Insurance plan not found');
  }

  const result = await executePayment({
    user: req.user,
    amount: plan.amount,
    type: 'send',
    category: 'insurance',
    title: `${plan.name} Policy`,
    partyName: 'OnePay Insurance Desk',
    upiId: 'insurance@onepay',
    pin,
    note: registrationOrMemberId || plan.subtitle,
    useWallet: Boolean(useWallet),
  });

  const policy = addInsurancePolicy({
    id: generateId('POL'),
    policyNumber: `ONPY-INS-${Math.floor(1000000 + Math.random() * 9000000)}`,
    userId: req.user.id,
    planId: plan.id,
    planName: plan.name,
    premiumPaid: plan.amount,
    nomineeName,
    coveredReference: registrationOrMemberId || req.user.name,
    transactionId: result.transaction.id,
    status: 'Active',
    validUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    createdAt: new Date().toISOString(),
  });

  return sendResponse(res, 201, { ...result, policy }, 'Insurance policy issued successfully');
});

const listMyInsurancePolicies = asyncHandler(async (req, res) => {
  const policies = getUserInsurancePolicies(req.user.id);
  return sendResponse(res, 200, policies, 'Insurance policies fetched');
});

function buildDynamicPlusPlans(settings) {
  return [
    {
      id: 'monthly',
      name: 'OnePay Plus Monthly',
      price: Number(settings.monthlyPrice ?? 99),
      durationDays: Number(settings.monthlyDurationDays ?? 30),
      badge: '1 Month Plan',
    },
    {
      id: 'annual',
      name: 'OnePay Plus Annual',
      price: Number(settings.annualPrice ?? 799),
      durationDays: Number(settings.annualDurationDays ?? 365),
      badge: 'Best Value',
    },
  ];
}

const getPlusPlans = asyncHandler(async (req, res) => {
  const activeUser = syncUserPlusStatus(req.user);
  const settings = getAppSettings();
  const quota = getMobileTransactionQuota(activeUser);
  const plans = buildDynamicPlusPlans(settings);

  return sendResponse(
    res,
    200,
    {
      isPlusMember: activeUser.isPlusMember,
      currentPlan: activeUser.plusPlan || null,
      expiresAt: activeUser.plusExpiresAt || null,
      plans,
      quota,
      settings,
      benefits: [
        'Unlimited Monthly Transactions (No 3-Tx Cap)',
        '₹2,00,000 Daily UPI Limit',
        'Flat 2% Assured Cashback on Recharges, Bills & Gift Cards',
        'Priority VIP Support 24x7',
      ],
    },
    'OnePay Plus plans fetched'
  );
});

const activatePlusMembership = asyncHandler(async (req, res) => {
  const activeUser = syncUserPlusStatus(req.user);
  const settings = getAppSettings();
  const plans = buildDynamicPlusPlans(settings);
  const planId = req.body.planId === 'annual' ? 'annual' : 'monthly';
  const plan = plans.find((p) => p.id === planId) || plans[0];
  const primaryBank = getPrimaryBank(activeUser.id);
  const useWallet = req.body.useWallet !== undefined ? Boolean(req.body.useWallet) : !primaryBank;

  const result = await executePayment({
    user: activeUser,
    amount: plan.price,
    type: 'send',
    category: 'membership',
    title: plan.name,
    partyName: 'OnePay Plus',
    upiId: 'plus@onepay',
    bankId: req.body.bankId,
    pin: req.body.pin || '1234',
    useWallet,
  });

  const baseMs =
    activeUser.isPlusMember && activeUser.plusExpiresAt
      ? Math.max(Date.now(), new Date(activeUser.plusExpiresAt).getTime())
      : Date.now();
  const expiresAt = new Date(baseMs + plan.durationDays * 24 * 60 * 60 * 1000).toISOString();
  updateUser(activeUser.id, {
    isPlusMember: true,
    plusPlan: plan.id,
    plusExpiresAt: expiresAt,
  });

  await flushDatabase();
  return sendResponse(
    res,
    200,
    { ...result, isPlusMember: true, plusPlan: plan.id, plusExpiresAt: expiresAt },
    'OnePay Plus membership activated'
  );
});

const listRewards = asyncHandler(async (req, res) => {
  const rewards = getUserRewards(req.user.id);
  const totalClaimed = roundAmount(
    rewards.filter((r) => r.status === 'Claimed').reduce((s, r) => s + Number(r.amount || 0), 0)
  );
  return sendResponse(
    res,
    200,
    {
      totalClaimed,
      unclaimedCount: rewards.filter((r) => r.status === 'Unclaimed').length,
      rewards,
    },
    'Rewards fetched'
  );
});

const claimReward = asyncHandler(async (req, res) => {
  const reward = findRewardById(req.params.rewardId, req.user.id);
  if (!reward) {
    throw new ApiError(404, 'Reward not found');
  }
  if (reward.status === 'Claimed') {
    throw new ApiError(400, 'Reward has already been claimed');
  }

  const primaryBank = getPrimaryBank(req.user.id);
  if (primaryBank) {
    primaryBank.balance = roundAmount(primaryBank.balance + Number(reward.amount));
  } else {
    updateUser(req.user.id, {
      walletBalance: roundAmount(req.user.walletBalance + Number(reward.amount)),
    });
  }

  reward.status = 'Claimed';
  reward.claimedAt = new Date().toISOString();
  saveDatabase();

  return sendResponse(
    res,
    200,
    {
      reward,
      bankBalance: primaryBank ? primaryBank.balance : null,
      walletBalance: req.user.walletBalance,
    },
    `₹${reward.amount} cashback claimed!`
  );
});

const createSupportTicket = asyncHandler(async (req, res) => {
  const { subject, message } = req.body;
  if (!subject || !message) {
    throw new ApiError(400, 'subject and message are required');
  }
  const ticket = addSupportTicket({
    id: generateId('TKT'),
    userId: req.user.id,
    subject: String(subject).trim(),
    message: String(message).trim(),
    status: 'Open',
    adminReply: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  return sendResponse(res, 201, ticket, 'Support ticket submitted');
});

const listMySupportTickets = asyncHandler(async (req, res) => {
  const tickets = getSupportTickets(req.user.id);
  return sendResponse(res, 200, tickets, 'Support tickets fetched');
});

const getAboutInfo = asyncHandler(async (req, res) => {
  return sendResponse(
    res,
    200,
    {
      appName: 'ONEPAY',
      version: '1.0.0',
      tagline: 'Fast, Secure & Rewarding UPI Payments',
      supportEmail: 'support@onepay.in',
      tollFree: '1800-120-ONEPAY',
      supportedLanguages: ['English', 'Hindi', 'Marathi', 'Tamil', 'Telugu', 'Bengali'],
      npciCertified: true,
    },
    'About ONEPAY fetched'
  );
});

module.exports = {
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
};
