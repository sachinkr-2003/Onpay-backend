const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendResponse } = require('../utils/ApiResponse');
const { getInitials, generateId } = require('../utils/helpers');
const {
  getUserContacts,
  addContact,
  updateContact,
  deleteContact,
  findUserByUpiId,
} = require('../models/store.model');

const listContacts = asyncHandler(async (req, res) => {
  let contacts = getUserContacts(req.user.id);
  if (req.query.recent === 'true') {
    contacts = contacts.filter((c) => c.isRecent);
  }
  if (req.query.favorite === 'true') {
    contacts = contacts.filter((c) => c.isFavorite);
  }
  if (req.query.search) {
    const q = String(req.query.search).toLowerCase();
    contacts = contacts.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        c.upiId.toLowerCase().includes(q)
    );
  }
  return sendResponse(res, 200, contacts, 'Contacts fetched');
});

const createContact = asyncHandler(async (req, res) => {
  const { fullName, phone, upiId } = req.body;
  if (!fullName || !phone || !upiId) {
    throw new ApiError(400, 'fullName, phone, and upiId are required');
  }

  const trimmedName = String(fullName).trim();
  const contact = addContact({
    id: generateId('cnt'),
    userId: req.user.id,
    name: trimmedName.split(/\s+/)[0],
    fullName: trimmedName,
    phone: String(phone).trim(),
    upiId: String(upiId).trim().toLowerCase(),
    initials: getInitials(trimmedName),
    hasPhotoAvatar: false,
    isRecent: true,
    isFavorite: Boolean(req.body.isFavorite),
  });

  return sendResponse(res, 201, contact, 'Contact added');
});

const patchContact = asyncHandler(async (req, res) => {
  const updates = {};
  if (typeof req.body.isFavorite === 'boolean') updates.isFavorite = req.body.isFavorite;
  if (typeof req.body.isRecent === 'boolean') updates.isRecent = req.body.isRecent;
  if (req.body.fullName) {
    const trimmed = String(req.body.fullName).trim();
    updates.fullName = trimmed;
    updates.name = trimmed.split(/\s+/)[0];
    updates.initials = getInitials(trimmed);
  }
  const updated = updateContact(req.params.contactId, req.user.id, updates);
  if (!updated) {
    throw new ApiError(404, 'Contact not found');
  }
  return sendResponse(res, 200, updated, 'Contact updated');
});

const removeContact = asyncHandler(async (req, res) => {
  const removed = deleteContact(req.params.contactId, req.user.id);
  if (!removed) {
    throw new ApiError(404, 'Contact not found');
  }
  return sendResponse(res, 200, removed, 'Contact removed');
});

const verifyUpiVpa = asyncHandler(async (req, res) => {
  const upiId = String(req.query.upiId || '').trim().toLowerCase();
  if (!upiId || !upiId.includes('@')) {
    throw new ApiError(400, 'Valid upiId query parameter is required');
  }

  const registeredUser = findUserByUpiId(upiId);
  if (registeredUser) {
    return sendResponse(
      res,
      200,
      {
        upiId: registeredUser.upiId,
        verified: true,
        accountHolderName: registeredUser.name,
        isOnPayUser: true,
      },
      'UPI ID verified'
    );
  }

  const existingContact = getUserContacts(req.user.id).find(
    (c) => c.upiId.toLowerCase() === upiId
  );
  const handle = upiId.split('@')[0].replace(/[._-]/g, ' ');
  const fallbackName = existingContact
    ? existingContact.fullName
    : handle.replace(/\b\w/g, (ch) => ch.toUpperCase());

  return sendResponse(
    res,
    200,
    {
      upiId,
      verified: true,
      accountHolderName: fallbackName,
      isOnPayUser: false,
    },
    'UPI ID verified'
  );
});

module.exports = {
  listContacts,
  createContact,
  patchContact,
  removeContact,
  verifyUpiVpa,
};
