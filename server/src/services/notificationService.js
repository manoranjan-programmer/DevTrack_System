import { Notification } from '../models/Notification.js';
import { ApiError } from '../utils/ApiError.js';

export async function createNotifications(entries) {
  const valid = entries.filter(
    (entry) =>
      entry &&
      entry.recipient &&
      (!entry.actor || entry.recipient.toString() !== entry.actor.toString()),
  );
  if (valid.length === 0) return [];
  try {
    const deduped = [];
    for (const entry of valid) {
      if (entry.issue) {
        const exists = await Notification.exists({
          recipient: entry.recipient,
          issue: entry.issue,
          type: entry.type,
          read: false,
        });
        if (exists) continue;
      }
      deduped.push(entry);
    }
    if (deduped.length === 0) return [];
    return await Notification.insertMany(deduped);
  } catch (error) {
    // Keep primary workflow resilient if notification persistence fails transiently.
    console.error('Failed to persist notifications', error);
    return [];
  }
}

export async function listUserNotifications(userId, { unreadOnly, page, limit }) {
  const filter = { recipient: userId };
  if (unreadOnly) filter.read = false;

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('project', 'name key')
      .populate('issue', 'issueId title status type')
      .populate('actor', 'name email')
      .lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ recipient: userId, read: false }),
  ]);

  return {
    notifications,
    unreadCount,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };
}

export async function markNotificationRead(userId, notificationId) {
  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, recipient: userId },
    { $set: { read: true } },
    { new: true },
  );
  if (!notification) throw new ApiError(404, 'Notification not found');
  return notification;
}

export async function markAllNotificationsRead(userId) {
  const result = await Notification.updateMany(
    { recipient: userId, read: false },
    { $set: { read: true } },
  );
  return { modifiedCount: result.modifiedCount };
}
