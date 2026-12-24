const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendResponse } = require('../utils/ApiResponse');
const { flushDatabase } = require('../config/db');
const { generateId } = require('../utils/helpers');
const {
  getUserBanks,
  findBankById,
  addBank,
  setPrimaryBank,
  deleteBank,
} = require('../models/store.model');
const { verifyUpiPin } = require('../services/auth.service');
const { SUPPORTED_BANKS } = require('../services/catalog.service');
const { discoverBanksForPhone, normalizePhone10 } = require('../services/bankDiscovery.service');

const listSupportedBanks = asyncHandler(async (req, res) => {
  return sendResponse(res, 200, SUPPORTED_BANKS, 'Supported banks fetched');
});

const discoverByPhone = asyncHandler(async (req, res) => {
  const phone = req.query.phone || req.user?.phone || '9876543210';
  const discovered = discoverBanksForPhone(phone);
  return sendResponse(
    res,
    200,
    {
      phone: normalizePhone10(phone),
      accounts: discovered,
    },
    `${discovered.length} bank account(s) linked to ${normalizePhone10(phone)}`
  );
});

const syncBanksByPhone = asyncHandler(async (req, res) => {
  const phone = req.body.phone || req.user.phone;
  const phone10 = normalizePhone10(phone);
  const discovered = discoverBanksForPhone(phone10);
  const existing = getUserBanks(req.user.id);
  const added = [];

  for (const item of discovered) {
    const already = existing.some(
      (b) => b.bankName === item.bankName && b.accountLast4 === item.accountLast4
    );
    if (!already) {
      const bank = addBank({
        id: generateId('bank'),
        userId: req.user.id,
        phone: phone10,
        bankName: item.bankName,
        accountLast4: item.accountLast4,
        ifsc: item.ifsc,
        accountType: item.accountType,
        balance: item.balance,
        isPrimary: existing.length === 0 && added.length === 0,
        accentColorHex: item.accentColorHex,
      });
      added.push(bank);
    }
  }

  await flushDatabase();
  return sendResponse(
    res,
    200,
    {
      phone: phone10,
      addedCount: added.length,
      banks: getUserBanks(req.user.id),
    },
    `${added.length > 0 ? added.length : 'All'} bank accounts synced for ${phone10}`
  );
});

const listBanks = asyncHandler(async (req, res) => {
  const banks = getUserBanks(req.user.id);
  return sendResponse(res, 200, banks, 'Bank accounts fetched');
});

const createBank = asyncHandler(async (req, res) => {
  const { bankName, accountLast4, ifsc, accountType = 'Savings Account', accentColorHex = '#4718B8' } =
    req.body;

  const existing = getUserBanks(req.user.id);
  const bank = addBank({
    id: generateId('bank'),
    userId: req.user.id,
    bankName: String(bankName).trim(),
    accountLast4: String(accountLast4),
    ifsc: String(ifsc).trim().toUpperCase(),
    accountType,
    balance: 15400.0,
    isPrimary: existing.length === 0,
    accentColorHex,
  });

  await flushDatabase();
  return sendResponse(res, 201, bank, 'Bank account linked successfully');
});

const makePrimaryBank = asyncHandler(async (req, res) => {
  const bank = findBankById(req.params.bankId, req.user.id);
  if (!bank) {
    throw new ApiError(404, 'Bank account not found');
  }
  const updated = setPrimaryBank(req.user.id, bank.id);
  return sendResponse(res, 200, updated, 'Primary bank account updated');
});

const checkBankBalance = asyncHandler(async (req, res) => {
  const bank = findBankById(req.params.bankId, req.user.id);
  if (!bank) {
    throw new ApiError(404, 'Bank account not found');
  }
  await verifyUpiPin(req.user, req.body.pin);
  return sendResponse(
    res,
    200,
    {
      bankId: bank.id,
      bankName: bank.bankName,
      accountLast4: bank.accountLast4,
      balance: bank.balance,
    },
    'Bank balance fetched'
  );
});

const removeBank = asyncHandler(async (req, res) => {
  const removed = deleteBank(req.user.id, req.params.bankId);
  if (!removed) {
    throw new ApiError(404, 'Bank account not found');
  }
  return sendResponse(res, 200, removed, 'Bank account unlinked');
});

module.exports = {
  listSupportedBanks,
  discoverByPhone,
  syncBanksByPhone,
  listBanks,
  createBank,
  makePrimaryBank,
  checkBankBalance,
  removeBank,
};
