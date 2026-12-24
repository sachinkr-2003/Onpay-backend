function validateSendMoney(body = {}) {
  const errors = [];
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    errors.push('amount must be a positive number');
  }
  if (!body.partyName || String(body.partyName).trim().length < 1) {
    errors.push('partyName is required');
  }
  if (!body.upiId || !String(body.upiId).includes('@')) {
    errors.push('Valid recipient upiId is required');
  }
  if (!body.useUpiLite && !body.useWallet && !body.pin) {
    errors.push('UPI pin is required for bank transfers');
  }
  return errors;
}

function validateReceiveMoney(body = {}) {
  const errors = [];
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    errors.push('amount must be a positive number');
  }
  if (!body.partyName || String(body.partyName).trim().length < 1) {
    errors.push('partyName is required');
  }
  return errors;
}

function validateScanPay(body = {}) {
  const errors = [];
  if (!body.qrData) {
    errors.push('qrData is required');
  }
  if (body.amount !== undefined && (!Number.isFinite(Number(body.amount)) || Number(body.amount) <= 0)) {
    errors.push('amount must be a positive number');
  }
  if (!body.useUpiLite && !body.useWallet && !body.pin) {
    errors.push('UPI pin is required for bank transfers');
  }
  return errors;
}

function validateMoneyRequest(body = {}) {
  const errors = [];
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    errors.push('amount must be a positive number');
  }
  if (!body.payerUpiId || !String(body.payerUpiId).includes('@')) {
    errors.push('Valid payerUpiId is required');
  }
  return errors;
}

module.exports = {
  validateSendMoney,
  validateReceiveMoney,
  validateScanPay,
  validateMoneyRequest,
};
