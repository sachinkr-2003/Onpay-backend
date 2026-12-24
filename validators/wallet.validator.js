function validateAmountBody(body = {}) {
  const errors = [];
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    errors.push('amount must be a positive number');
  }
  return errors;
}

module.exports = {
  validateAmountBody,
};
