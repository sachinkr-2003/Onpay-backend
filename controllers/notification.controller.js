const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendResponse } = require('../utils/ApiResponse');
const {
  getUserNotifications,
  markNotificationsRead,
  deleteNotification,
} = require('../models/store.model');

const listNotifications = asyncHandler(async (req, res) => {
  let notifications = getUserNotifications(req.user.id);
  if (req.query.unreadOnly === 'true') {
    notifications = notifications.filter((n) => n.isUnread);
  }
  const unreadCount = getUserNotifications(req.user.id).filter((n) => n.isUnread).length;
  return sendResponse(
    res,
    200,
    {
      unreadCount,
      notifications,
    },
    'Notifications fetched'
  );
});

const markAllAsRead = asyncHandler(async (req, res) => {
  const updated = markNotificationsRead(req.user.id);
  return sendResponse(res, 200, updated, 'All notifications marked as read');
});

const markOneAsRead = asyncHandler(async (req, res) => {
  const updated = markNotificationsRead(req.user.id, req.params.notificationId);
  return sendResponse(res, 200, updated, 'Notification marked as read');
});

const removeNotification = asyncHandler(async (req, res) => {
  const removed = deleteNotification(req.user.id, req.params.notificationId);
  if (!removed) {
    throw new ApiError(404, 'Notification not found');
  }
  return sendResponse(res, 200, removed, 'Notification deleted');
});

module.exports = {
  listNotifications,
  markAllAsRead,
  markOneAsRead,
  removeNotification,
};
