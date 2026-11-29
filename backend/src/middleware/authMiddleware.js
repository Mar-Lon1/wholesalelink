const { verifyToken } = require('../config/jwt');
const prisma = require('../config/prisma');

/**
 * Middleware: require a valid JWT cookie. Attaches req.user on success.
 */
async function authenticate(req, res, next) {
  try {
    let token = req.cookies?.wl_token;
    if (!token && req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    }
    if (!token) {
      return res.status(401).json({ success: false, message: 'Not authenticated' });
    }

    const decoded = verifyToken(token);
    const user = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: {
        id: true,
        email: true,
        role: true,
        approvalStatus: true,
        rejectionReason: true,
        reviewedAt: true,
        profile: {
          select: {
            businessName: true,
            location: true,
            active: true,
          },
        },
      },
    });

    if (!user) {
      return res.status(401).json({ success: false, message: 'User not found' });
    }

    if (user.profile && user.profile.active === false) {
      return res.status(403).json({ success: false, message: 'Account is deactivated' });
    }

    req.user = user;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, message: 'Session expired, please login again' });
    }
    return res.status(401).json({ success: false, message: 'Invalid token' });
  }
}

/**
 * Middleware factory: require a specific role.
 */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Not authenticated' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'Forbidden: insufficient role' });
    }
    next();
  };
}

/**
 * Middleware: require that a farmer (WHOLESALER) or food vendor (RETAILER)
 * has been approved by an administrator before performing marketplace actions.
 */
function requireApproved(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Not authenticated' });
  }
  if (req.user.role === 'ADMIN') {
    return next();
  }
  if (req.user.approvalStatus !== 'APPROVED') {
    if (req.user.approvalStatus === 'REJECTED') {
      const reasonSuffix = req.user.rejectionReason ? ` Reason: ${req.user.rejectionReason}` : '';
      return res.status(403).json({
        success: false,
        code: 'ACCOUNT_REJECTED',
        message: `Your account application was not approved.${reasonSuffix}`,
      });
    }

    const actionText =
      req.user.role === 'WHOLESALER'
        ? 'post or manage farm produce'
        : req.user.role === 'RETAILER'
        ? 'request farm produce'
        : 'perform this action';

    return res.status(403).json({
      success: false,
      code: 'ACCOUNT_PENDING_APPROVAL',
      message: `Your account is pending admin approval before you can ${actionText}.`,
    });
  }
  next();
}

module.exports = { authenticate, requireRole, requireApproved };
