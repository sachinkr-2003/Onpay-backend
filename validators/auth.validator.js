function validateRegister(body = {}) {
  const errors = [];
  if (!body.name || String(body.name).trim().length < 2) {
    errors.push('name must be at least 2 characters');
  }
  if (!body.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(body.email))) {
    errors.push('Valid email is required');
  }
  if (!body.phone || String(body.phone).replace(/\D/g, '').length < 10) {
    errors.push('Valid phone number with at least 10 digits is required');
  }
  if (!body.password || String(body.password).length < 6) {
    errors.push('password must be at least 6 characters');
  }
  if (body.upiPin !== undefined && !/^\d{4,6}$/.test(String(body.upiPin))) {
    errors.push('upiPin must be 4 to 6 digits');
  }
  return errors;
}

function validateLogin(body = {}) {
  const errors = [];
  if (!body.identifier && !body.email) {
    errors.push('identifier (email, phone, or upiId) is required');
  }
  if (!body.password) {
    errors.push('password is required');
  }
  return errors;
}

function validateResetPassword(body = {}) {
  const errors = [];
  if (!body.email) errors.push('email is required');
  if (!body.otp || !/^\d{6}$/.test(String(body.otp))) errors.push('6-digit otp is required');
  if (!body.newPassword || String(body.newPassword).length < 6) {
    errors.push('newPassword must be at least 6 characters');
  }
  return errors;
}

module.exports = {
  validateRegister,
  validateLogin,
  validateResetPassword,
};
