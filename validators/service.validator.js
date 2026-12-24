function validateRecharge(body = {}) {
  const errors = [];
  if (!body.mobileNumber || String(body.mobileNumber).replace(/\D/g, '').length < 10) {
    errors.push('Valid 10-digit mobileNumber is required');
  }
  if (!body.operator) {
    errors.push('operator is required');
  }
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    errors.push('amount must be a positive number');
  }
  return errors;
}

function validateBillPayment(body = {}) {
  const errors = [];
  if (!body.billerName) {
    errors.push('billerName is required');
  }
  if (!body.consumerNumber) {
    errors.push('consumerNumber is required');
  }
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    errors.push('amount must be a positive number');
  }
  return errors;
}

module.exports = {
  validateRecharge,
  validateBillPayment,
};
