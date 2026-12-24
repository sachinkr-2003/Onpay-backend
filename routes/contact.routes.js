const express = require('express');
const {
  listContacts,
  createContact,
  patchContact,
  removeContact,
  verifyUpiVpa,
} = require('../controllers/contact.controller');
const { authenticate } = require('../middlewares/auth.middleware');

const router = express.Router();

router.use(authenticate);

router.get('/verify-upi', verifyUpiVpa);
router.get('/', listContacts);
router.post('/', createContact);
router.patch('/:contactId', patchContact);
router.delete('/:contactId', removeContact);

module.exports = router;
