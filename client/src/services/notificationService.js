import { api } from './api.js';

export async function getNotifications(params = {}) {
  const response = await api.get('/notifications', { params });
  return response.data;
}

export async function markNotificationRead(notificationId) {
  const response = await api.patch(`/notifications/${notificationId}/read`);
  return response.data.data.notification;
}

export async function markAllNotificationsRead() {
  const response = await api.patch('/notifications/read-all');
  return response.data.data;
}
