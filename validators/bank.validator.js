function validateAddBank(body = {}) {
  const errors = [];
  if (!body.bankName || String(body.bankName).trim().length < 2) {
    errors.push('bankName is required');
  }
  if (!body.accountLast4 || !/^\d{4}$/.test(String(body.accountLast4))) {
    errors.push('accountLast4 must be exactly 4 digits');
  }
  if (!body.ifsc || !/^[A-Za-z]{4}0[A-Za-z0-9]{6}$/.test(String(body.ifsc).trim())) {
    errors.push('Valid 11-character IFSC code is required');
  }
  return errors;
}

module.exports = {
  validateAddBank,
};
