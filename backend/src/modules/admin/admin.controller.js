const { z } = require('zod');
const prisma = require('../../config/prisma');
const { createError } = require('../../middleware/errorMiddleware');

const VALID_ROLES = ['WHOLESALER', 'RETAILER'];
const VALID_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'];

const approvalDecisionSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED', 'PENDING']),
  rejectionReason: z.string().trim().max(500).optional(),
});

function parsePositiveInt(value, fallback, max = Number.MAX_SAFE_INTEGER) {
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed) || parsed < 1) return fallback;
  return Math.min(max, parsed);
}

const USER_ADMIN_SELECT = {
  id: true,
  email: true,
  role: true,
  approvalStatus: true,
  rejectionReason: true,
  reviewedAt: true,
  reviewedById: true,
  createdAt: true,
  updatedAt: true,
  profile: {
    select: {
      businessName: true,
      supplierType: true,
      contactName: true,
      phone: true,
      location: true,
      description: true,
      active: true,
    },
  },
  _count: {
    select: {
      products: true,
      orders: true,
    },
  },
};

/**
 * Build real 4-week growth series (users registered & orders placed per week).
 */
function buildWeeklyGrowthSeries(users, orders, now = new Date()) {
  const MS_PER_WEEK = 7 * 24 * 60 * 60 * 1000;
  const buckets = [];
  for (let i = 3; i >= 0; i -= 1) {
    const end = new Date(now.getTime() - i * MS_PER_WEEK);
    const start = new Date(end.getTime() - MS_PER_WEEK);
    buckets.push({
      label: `Week ${4 - i}`,
      start,
      end,
      users: 0,
      orders: 0,
    });
  }

  for (const u of users || []) {
    const created = new Date(u.createdAt);
    const bucket = buckets.find((b) => created >= b.start && created <= b.end);
    if (bucket) bucket.users += 1;
  }
  for (const o of orders || []) {
    const created = new Date(o.createdAt);
    const bucket = buckets.find((b) => created >= b.start && created <= b.end);
    if (bucket) bucket.orders += 1;
  }

  return buckets.map(({ label, users: userCount, orders: orderCount }) => ({
    label,
    users: userCount,
    orders: orderCount,
  }));
}

/**
 * GET /api/v1/admin/overview
 * Summary metrics for farmers (WHOLESALER) and food vendors (RETAILER),
 * plus real sales totals, recent orders, and 4-week platform growth series.
 */
async function getOverview(_req, res, next) {
  try {
    const fourWeeksAgo = new Date(Date.now() - 28 * 24 * 60 * 60 * 1000);

    const [
      farmersPending,
      farmersApproved,
      farmersRejected,
      vendorsPending,
      vendorsApproved,
      vendorsRejected,
      totalProducts,
      totalOrders,
      recentPending,
      salesAgg,
      recentOrders,
      recentUsersForChart,
      recentOrdersForChart,
    ] = await Promise.all([
      prisma.user.count({ where: { role: 'WHOLESALER', approvalStatus: 'PENDING' } }),
      prisma.user.count({ where: { role: 'WHOLESALER', approvalStatus: 'APPROVED' } }),
      prisma.user.count({ where: { role: 'WHOLESALER', approvalStatus: 'REJECTED' } }),
      prisma.user.count({ where: { role: 'RETAILER', approvalStatus: 'PENDING' } }),
      prisma.user.count({ where: { role: 'RETAILER', approvalStatus: 'APPROVED' } }),
      prisma.user.count({ where: { role: 'RETAILER', approvalStatus: 'REJECTED' } }),
      prisma.product.count({ where: { active: true } }),
      prisma.order.count(),
      prisma.user.findMany({
        where: { role: { in: VALID_ROLES }, approvalStatus: 'PENDING' },
        select: USER_ADMIN_SELECT,
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
      prisma.order.aggregate
        ? prisma.order.aggregate({
            where: { status: { not: 'CANCELLED' } },
            _sum: { subtotal: true },
          })
        : Promise.resolve({ _sum: { subtotal: 0 } }),
      prisma.order.findMany
        ? prisma.order.findMany({
            select: {
              id: true,
              reference: true,
              status: true,
              subtotal: true,
              createdAt: true,
              retailer: { select: { profile: { select: { businessName: true } } } },
              _count: { select: { items: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 5,
          })
        : Promise.resolve([]),
      prisma.user.findMany({
        where: { role: { in: VALID_ROLES }, createdAt: { gte: fourWeeksAgo } },
        select: { createdAt: true },
      }),
      prisma.order.findMany
        ? prisma.order.findMany({
            where: { createdAt: { gte: fourWeeksAgo } },
            select: { createdAt: true },
          })
        : Promise.resolve([]),
    ]);

    const farmersTotal = farmersPending + farmersApproved + farmersRejected;
    const vendorsTotal = vendorsPending + vendorsApproved + vendorsRejected;
    const totalSales = Number(salesAgg?._sum?.subtotal || 0);
    const growthSeries = buildWeeklyGrowthSeries(recentUsersForChart, recentOrdersForChart);

    res.json({
      success: true,
      data: {
        counts: {
          farmers: {
            total: farmersTotal,
            pending: farmersPending,
            approved: farmersApproved,
            rejected: farmersRejected,
          },
          vendors: {
            total: vendorsTotal,
            pending: vendorsPending,
            approved: vendorsApproved,
            rejected: vendorsRejected,
          },
          totalAccounts: farmersTotal + vendorsTotal,
          pendingApprovals: farmersPending + vendorsPending,
          activeProducts: totalProducts,
          totalOrders,
          totalSales,
        },
        recentPending,
        recentOrders: recentOrders || [],
        growthSeries,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/v1/admin/users
 * List farmer and food vendor sign-up records with filtering and search.
 */
async function listUsers(req, res, next) {
  try {
    const { role, status, search, page = '1', limit = '20' } = req.query;
    const pageNum = parsePositiveInt(page, 1);
    const limitNum = parsePositiveInt(limit, 20, 50);
    const skip = (pageNum - 1) * limitNum;

    const where = {
      role: { in: VALID_ROLES },
    };

    if (role) {
      const normalizedRole = String(role).toUpperCase();
      if (!VALID_ROLES.includes(normalizedRole)) {
        throw createError(400, `Invalid role filter. Must be one of: ${VALID_ROLES.join(', ')}`);
      }
      where.role = normalizedRole;
    }

    if (status) {
      const normalizedStatus = String(status).toUpperCase();
      if (!VALID_STATUSES.includes(normalizedStatus)) {
        throw createError(400, `Invalid status filter. Must be one of: ${VALID_STATUSES.join(', ')}`);
      }
      where.approvalStatus = normalizedStatus;
    }

    if (search && String(search).trim()) {
      const q = String(search).trim();
      where.OR = [
        { email: { contains: q, mode: 'insensitive' } },
        { profile: { businessName: { contains: q, mode: 'insensitive' } } },
        { profile: { contactName: { contains: q, mode: 'insensitive' } } },
        { profile: { phone: { contains: q, mode: 'insensitive' } } },
        { profile: { location: { contains: q, mode: 'insensitive' } } },
        { profile: { supplierType: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: USER_ADMIN_SELECT,
        orderBy: [{ createdAt: 'desc' }],
        skip,
        take: limitNum,
      }),
      prisma.user.count({ where }),
    ]);

    res.json({
      success: true,
      data: {
        users,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          totalPages: Math.ceil(total / limitNum),
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/v1/admin/users/:id
 * Inspect full sign-up details for a specific farmer or vendor.
 */
async function getUserById(req, res, next) {
  try {
    const user = await prisma.user.findFirst({
      where: { id: req.params.id, role: { in: VALID_ROLES } },
      select: USER_ADMIN_SELECT,
    });

    if (!user) {
      throw createError(404, 'Account not found');
    }

    res.json({ success: true, data: { user } });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/v1/admin/users/:id/approval
 * Accept (APPROVED), reject (REJECTED), or reset to PENDING a farmer/vendor account.
 */
async function updateUserApproval(req, res, next) {
  try {
    const data = approvalDecisionSchema.parse(req.body);

    const target = await prisma.user.findUnique({
      where: { id: req.params.id },
      select: { id: true, role: true, approvalStatus: true },
    });

    if (!target) {
      throw createError(404, 'Account not found');
    }
    if (target.role === 'ADMIN') {
      throw createError(403, 'Cannot change approval status of an administrator account');
    }

    const updated = await prisma.user.update({
      where: { id: req.params.id },
      data: {
        approvalStatus: data.status,
        reviewedAt: new Date(),
        reviewedById: req.user.id,
        rejectionReason: data.status === 'REJECTED' ? data.rejectionReason || null : null,
      },
      select: USER_ADMIN_SELECT,
    });

    const roleLabel = updated.role === 'WHOLESALER' ? 'Farmer / Wholesaler' : 'Food Vendor';
    const message =
      data.status === 'APPROVED'
        ? `${roleLabel} account approved.`
        : data.status === 'REJECTED'
        ? `${roleLabel} account rejected.`
        : `${roleLabel} account moved back to pending review.`;

    res.json({ success: true, message, data: { user: updated } });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getOverview,
  listUsers,
  getUserById,
  updateUserApproval,
};
