const express = require('express');
const {
  register,
  login,
  refreshToken,
  logout,
  forgotPassword,
  resetPassword,
  changePassword,
  verifyPin,
  getProfile,
} = require('../controllers/auth.controller');
const { authenticate } = require('../middlewares/auth.middleware');
const validate = require('../middlewares/validate.middleware');
const {
  validateRegister,
  validateLogin,
  validateResetPassword,
} = require('../validators/auth.validator');

const router = express.Router();

router.post('/register', validate(validateRegister), register);
router.post('/login', validate(validateLogin), login);
router.post('/refresh', refreshToken);
router.post('/logout', logout);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', validate(validateResetPassword), resetPassword);

router.get('/me', authenticate, getProfile);
router.patch('/change-password', authenticate, changePassword);
router.post('/verify-pin', authenticate, verifyPin);

module.exports = router;
