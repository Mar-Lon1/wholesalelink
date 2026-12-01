const prisma = require('../../config/prisma');
const { createError } = require('../../middleware/errorMiddleware');
const { checkExpiringRequestsForVendor } = require('./notifications.service');

async function getNotifications(req, res, next) {
  try {
    if (req.user.role === 'RETAILER') {
      await checkExpiringRequestsForVendor(req.user.id);
    }

    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: req.user.id },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      prisma.notification.count({
        where: { userId: req.user.id, read: false },
      }),
    ]);

    res.json({
      success: true,
      data: { notifications, unreadCount },
    });
  } catch (err) {
    next(err);
  }
}

async function markRead(req, res, next) {
  try {
    const updated = await prisma.notification.updateMany({
      where: { id: req.params.id, userId: req.user.id },
      data: { read: true },
    });

    if (updated.count === 0) {
      throw createError(404, 'Notification not found');
    }

    res.json({ success: true, message: 'Notification marked as read' });
  } catch (err) {
    next(err);
  }
}

async function markAllRead(req, res, next) {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.user.id, read: false },
      data: { read: true },
    });

    res.json({ success: true, message: 'All notifications marked as read' });
  } catch (err) {
    next(err);
  }
}

module.exports = { getNotifications, markRead, markAllRead };
