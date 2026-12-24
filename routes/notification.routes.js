const express = require('express');
const {
  listNotifications,
  markAllAsRead,
  markOneAsRead,
  removeNotification,
} = require('../controllers/notification.controller');
const { authenticate } = require('../middlewares/auth.middleware');

const router = express.Router();

router.use(authenticate);

router.get('/', listNotifications);
router.patch('/read-all', markAllAsRead);
router.patch('/:notificationId/read', markOneAsRead);
router.delete('/:notificationId', removeNotification);

module.exports = router;
