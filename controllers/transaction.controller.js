const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendResponse } = require('../utils/ApiResponse');
const { saveDatabase } = require('../config/db');
const { generateId, paginate, roundAmount } = require('../utils/helpers');
const {
  getUserTransactions,
  findTransactionById,
  findUserByUpiId,
  getPaymentRequestsForUser,
  findPaymentRequestById,
  addPaymentRequest,
  addNotification,
  addDispute,
  getDisputes,
} = require('../models/store.model');
const { executePayment, parseUpiQrPayload } = require('../services/payment.service');

const listTransactions = asyncHandler(async (req, res) => {
  let items = getUserTransactions(req.user.id);
  const { bankId, type, category, status, search, minAmount, maxAmount, page, limit } = req.query;

  if (bankId) {
    items = items.filter((t) => t.bankId === String(bankId));
  }

  if (type && ['send', 'receive', 'recharge'].includes(String(type))) {
    items = items.filter((t) => t.type === String(type));
  }
  if (category) {
    items = items.filter((t) => t.category === String(category));
  }
  if (status) {
    items = items.filter((t) => String(t.status).toLowerCase() === String(status).toLowerCase());
  }
  if (minAmount !== undefined && Number.isFinite(Number(minAmount))) {
    items = items.filter((t) => Number(t.amount) >= Number(minAmount));
  }
  if (maxAmount !== undefined && Number.isFinite(Number(maxAmount))) {
    items = items.filter((t) => Number(t.amount) <= Number(maxAmount));
  }
  if (search) {
    const q = String(search).toLowerCase();
    items = items.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.partyName.toLowerCase().includes(q) ||
        t.upiId.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q) ||
        String(t.utrNumber || '').toLowerCase().includes(q)
    );
  }

  if (page || limit) {
    const paged = paginate(items, page, limit);
    return sendResponse(res, 200, paged, 'Transactions fetched');
  }

  return sendResponse(res, 200, items, 'Transactions fetched');
});

const getTransactionSummary = asyncHandler(async (req, res) => {
  const items = getUserTransactions(req.user.id);
  const totalSent = roundAmount(
    items.filter((t) => t.type === 'send').reduce((sum, t) => sum + Number(t.amount || 0), 0)
  );
  const totalReceived = roundAmount(
    items.filter((t) => t.type === 'receive').reduce((sum, t) => sum + Number(t.amount || 0), 0)
  );
  const totalRecharges = roundAmount(
    items.filter((t) => t.type === 'recharge').reduce((sum, t) => sum + Number(t.amount || 0), 0)
  );

  const byCategory = {};
  for (const tx of items) {
    const key = tx.category || tx.type || 'other';
    byCategory[key] = roundAmount((byCategory[key] || 0) + Number(tx.amount || 0));
  }

  return sendResponse(
    res,
    200,
    {
      totalTransactions: items.length,
      totalSent,
      totalReceived,
      totalRecharges,
      netFlow: roundAmount(totalReceived - totalSent - totalRecharges),
      byCategory,
    },
    'Transaction summary fetched'
  );
});

const getTransactionDetail = asyncHandler(async (req, res) => {
  const tx = findTransactionById(req.params.transactionId, req.user.id);
  if (!tx) {
    throw new ApiError(404, 'Transaction not found');
  }
  const disputes = getDisputes(req.user.id).filter((d) => d.transactionId === tx.id);
  return sendResponse(res, 200, { ...tx, disputes }, 'Transaction detail fetched');
});

const sendMoney = asyncHandler(async (req, res) => {
  const idempotencyKey = req.headers['idempotency-key'] || req.body.idempotencyKey || null;
  const result = await executePayment({
    user: req.user,
    amount: req.body.amount,
    type: 'send',
    category: req.body.category || 'transfer',
    title: req.body.title || `Sent to ${req.body.partyName}`,
    partyName: req.body.partyName,
    upiId: req.body.upiId,
    bankId: req.body.bankId,
    pin: req.body.pin,
    note: req.body.note || '',
    useWallet: Boolean(req.body.useWallet),
    useUpiLite: Boolean(req.body.useUpiLite),
    idempotencyKey,
  });
  return sendResponse(res, 201, result, 'Payment completed successfully');
});

const receiveMoney = asyncHandler(async (req, res) => {
  const result = await executePayment({
    user: req.user,
    amount: req.body.amount,
    type: 'receive',
    category: 'transfer',
    title: req.body.title || `Received from ${req.body.partyName}`,
    partyName: req.body.partyName,
    upiId: req.body.upiId || 'sender@onepay',
    bankId: req.body.bankId,
    note: req.body.note || '',
  });
  return sendResponse(res, 201, result, 'Amount credited successfully');
});

const scanAndPay = asyncHandler(async (req, res) => {
  const parsed = parseUpiQrPayload(req.body.qrData);
  const amount = req.body.amount !== undefined ? Number(req.body.amount) : parsed.amount;
  if (!amount || amount <= 0) {
    throw new ApiError(400, 'Amount is required when QR does not include an amount');
  }

  const idempotencyKey = req.headers['idempotency-key'] || req.body.idempotencyKey || null;
  const result = await executePayment({
    user: req.user,
    amount,
    type: 'send',
    category: 'qr_pay',
    title: `Paid to ${parsed.partyName}`,
    partyName: parsed.partyName,
    upiId: parsed.upiId,
    bankId: req.body.bankId,
    pin: req.body.pin,
    note: req.body.note || parsed.note || 'QR Scan & Pay',
    useWallet: Boolean(req.body.useWallet),
    useUpiLite: Boolean(req.body.useUpiLite),
    idempotencyKey,
  });

  return sendResponse(res, 201, { ...result, parsedQr: parsed }, 'QR payment completed successfully');
});

const listPaymentRequests = asyncHandler(async (req, res) => {
  const requests = getPaymentRequestsForUser(req.user.id);
  return sendResponse(
    res,
    200,
    {
      incoming: requests.filter((r) => r.payerId === req.user.id),
      outgoing: requests.filter((r) => r.requesterId === req.user.id),
    },
    'Payment requests fetched'
  );
});

const createPaymentRequest = asyncHandler(async (req, res) => {
  const payerUpiId = String(req.body.payerUpiId).trim().toLowerCase();
  const amount = roundAmount(req.body.amount);
  const payer = findUserByUpiId(payerUpiId);

  if (payer && payer.id === req.user.id) {
    throw new ApiError(400, 'You cannot request money from yourself');
  }

  const requestRecord = addPaymentRequest({
    id: generateId('REQ'),
    requesterId: req.user.id,
    requesterName: req.user.name,
    requesterUpiId: req.user.upiId,
    payerId: payer ? payer.id : null,
    payerName: payer ? payer.name : req.body.payerName || payerUpiId.split('@')[0],
    payerUpiId,
    amount,
    note: String(req.body.note || '').trim(),
    status: 'Pending',
    createdAt: new Date().toISOString(),
  });

  if (payer) {
    addNotification({
      id: generateId('n'),
      userId: payer.id,
      title: `Money Request: ₹${amount}`,
      message: `${req.user.name} requested ₹${amount}${requestRecord.note ? ` (${requestRecord.note})` : ''}.`,
      timeAgo: 'Just now',
      category: 'payment',
      colorHex: '#4718B8',
      isUnread: true,
      createdAt: new Date().toISOString(),
    });
  }

  return sendResponse(res, 201, requestRecord, 'Payment request sent');
});

const respondToPaymentRequest = asyncHandler(async (req, res) => {
  const { action, pin, useWallet, useUpiLite } = req.body;
  const reqRecord = findPaymentRequestById(req.params.requestId);

  if (!reqRecord) {
    throw new ApiError(404, 'Payment request not found');
  }
  if (reqRecord.payerId !== req.user.id && reqRecord.payerUpiId !== req.user.upiId) {
    throw new ApiError(403, 'You are not authorized to respond to this request');
  }
  if (reqRecord.status !== 'Pending') {
    throw new ApiError(400, `Payment request is already ${reqRecord.status}`);
  }

  if (action === 'decline') {
    reqRecord.status = 'Declined';
    reqRecord.respondedAt = new Date().toISOString();
    saveDatabase();
    return sendResponse(res, 200, reqRecord, 'Payment request declined');
  }

  if (action !== 'accept') {
    throw new ApiError(400, 'action must be accept or decline');
  }

  const paymentResult = await executePayment({
    user: req.user,
    amount: reqRecord.amount,
    type: 'send',
    category: 'request_pay',
    title: `Paid Request to ${reqRecord.requesterName}`,
    partyName: reqRecord.requesterName,
    upiId: reqRecord.requesterUpiId,
    pin,
    note: reqRecord.note,
    useWallet: Boolean(useWallet),
    useUpiLite: Boolean(useUpiLite),
  });

  reqRecord.status = 'Paid';
  reqRecord.transactionId = paymentResult.transaction.id;
  reqRecord.respondedAt = new Date().toISOString();
  saveDatabase();

  return sendResponse(
    res,
    200,
    { request: reqRecord, payment: paymentResult },
    'Payment request fulfilled'
  );
});

const raiseTransactionDispute = asyncHandler(async (req, res) => {
  const tx = findTransactionById(req.params.transactionId, req.user.id);
  if (!tx) {
    throw new ApiError(404, 'Transaction not found');
  }
  const { reason, description = '' } = req.body;
  if (!reason || String(reason).trim().length < 3) {
    throw new ApiError(400, 'Dispute reason is required');
  }

  const dispute = addDispute({
    id: generateId('DSP'),
    transactionId: tx.id,
    userId: req.user.id,
    amount: tx.amount,
    reason: String(reason).trim(),
    description: String(description).trim(),
    status: 'Open',
    resolutionNote: null,
    createdAt: new Date().toISOString(),
  });

  return sendResponse(res, 201, dispute, 'Transaction dispute raised successfully');
});

module.exports = {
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
};
