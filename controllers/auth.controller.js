const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendResponse } = require('../utils/ApiResponse');
const {
  registerUser,
  loginUser,
  refreshAuthSession,
  logoutSession,
  requestPasswordReset,
  resetPasswordWithOtp,
  changeAccountPassword,
  verifyUpiPin,
} = require('../services/auth.service');
const { sanitizeUser } = require('../models/store.model');

const register = asyncHandler(async (req, res) => {
  const result = await registerUser(req.body);
  return sendResponse(res, 201, result, 'User registered successfully');
});

const login = asyncHandler(async (req, res) => {
  const identifier = req.body.identifier || req.body.email;
  const result = await loginUser({ identifier, password: req.body.password });
  return sendResponse(res, 200, result, 'Login successful');
});

const refreshToken = asyncHandler(async (req, res) => {
  if (!req.body.refreshToken) {
    throw new ApiError(400, 'refreshToken is required');
  }
  const result = await refreshAuthSession(req.body.refreshToken);
  return sendResponse(res, 200, result, 'Token refreshed successfully');
});

const logout = asyncHandler(async (req, res) => {
  logoutSession(req.body.refreshToken);
  return sendResponse(res, 200, null, 'Logged out successfully');
});

const forgotPassword = asyncHandler(async (req, res) => {
  if (!req.body.email) {
    throw new ApiError(400, 'email is required');
  }
  const result = await requestPasswordReset(req.body.email);
  return sendResponse(res, 200, result, 'Password reset OTP generated');
});

const resetPassword = asyncHandler(async (req, res) => {
  await resetPasswordWithOtp(req.body);
  return sendResponse(res, 200, null, 'Password reset successful');
});

const changePassword = asyncHandler(async (req, res) => {
  await changeAccountPassword(req.user, req.body);
  return sendResponse(res, 200, null, 'Password updated successfully');
});

const verifyPin = asyncHandler(async (req, res) => {
  await verifyUpiPin(req.user, req.body.pin);
  return sendResponse(res, 200, { verified: true }, 'UPI PIN verified');
});

const getProfile = asyncHandler(async (req, res) => {
  return sendResponse(res, 200, sanitizeUser(req.user), 'Profile fetched successfully');
});

module.exports = {
  register,
  login,
  refreshToken,
  logout,
  forgotPassword,
  resetPassword,
  changePassword,
  verifyPin,
  getProfile,
};
