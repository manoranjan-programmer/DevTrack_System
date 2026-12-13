import {
  listUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/notificationService.js';

export async function listNotificationsHandler(request, response) {
  const result = await listUserNotifications(request.user.id, request.validatedQuery);
  response.status(200).json({
    success: true,
    data: result.notifications,
    unreadCount: result.unreadCount,
    pagination: result.pagination,
  });
}

export async function markNotificationReadHandler(request, response) {
  const notification = await markNotificationRead(
    request.user.id,
    request.params.notificationId,
  );
  response.status(200).json({
    success: true,
    message: 'Notification marked as read',
    data: { notification },
  });
}

export async function markAllNotificationsReadHandler(request, response) {
  const result = await markAllNotificationsRead(request.user.id);
  response.status(200).json({
    success: true,
    message: 'All notifications marked as read',
    data: result,
  });
}
