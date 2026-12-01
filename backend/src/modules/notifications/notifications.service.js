const prisma = require('../../config/prisma');

/**
 * Create a single in-app notification safely (never throws into caller transaction).
 */
async function createNotification({ userId, type, title, message, link = null }) {
  try {
    if (!prisma.notification?.create || !userId) return null;
    return await prisma.notification.create({
      data: { userId, type, title, message, link },
    });
  } catch (err) {
    console.error('[NOTIFICATION ERROR]', err.message);
    return null;
  }
}

/**
 * Notify multiple users in bulk safely.
 */
async function createNotificationsBulk(items) {
  try {
    if (!prisma.notification?.createMany || !Array.isArray(items) || items.length === 0) return;
    await prisma.notification.createMany({ data: items });
  } catch (err) {
    console.error('[NOTIFICATION BULK ERROR]', err.message);
  }
}

/**
 * Notify all approved active farmers when a new matching produce request is published.
 */
async function notifyApprovedFarmers({ type, title, message, link }) {
  try {
    if (!prisma.user?.findMany || !prisma.notification?.createMany) return;
    const farmers = await prisma.user.findMany({
      where: { role: 'WHOLESALER', approvalStatus: 'APPROVED', profile: { active: true } },
      select: { id: true },
      take: 500,
    });
    if (farmers.length === 0) return;
    await prisma.notification.createMany({
      data: farmers.map((f) => ({
        userId: f.id,
        type,
        title,
        message,
        link: link || null,
      })),
    });
  } catch (err) {
    console.error('[NOTIFICATION FARMERS ERROR]', err.message);
  }
}

/**
 * Check if any of a vendor's open/partially-fulfilled requests are expiring within 24 hours
 * and send a one-time expiry warning notification.
 */
async function checkExpiringRequestsForVendor(vendorId) {
  try {
    if (!prisma.produceRequest?.findMany || !prisma.notification?.findFirst) return;
    const now = new Date();
    const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    const soonExpiring = await prisma.produceRequest.findMany({
      where: {
        vendorId,
        status: { in: ['OPEN', 'PARTIALLY_FULFILLED'] },
        offerDeadline: { gt: now, lte: in24Hours },
      },
      select: { id: true, reference: true, produceName: true, offerDeadline: true },
    });

    for (const req of soonExpiring) {
      const link = `/requests/${req.id}`;
      const existing = await prisma.notification.findFirst({
        where: { userId: vendorId, type: 'REQUEST_EXPIRING_SOON', link },
        select: { id: true },
      });
      if (!existing) {
        await createNotification({
          userId: vendorId,
          type: 'REQUEST_EXPIRING_SOON',
          title: 'Produce Request Expiring Soon',
          message: `Your request ${req.reference} (${req.produceName}) closes within 24 hours. Review incoming offers before it expires.`,
          link,
        });
      }
    }
  } catch (err) {
    console.error('[EXPIRY CHECK ERROR]', err.message);
  }
}

module.exports = {
  createNotification,
  createNotificationsBulk,
  notifyApprovedFarmers,
  checkExpiringRequestsForVendor,
};
