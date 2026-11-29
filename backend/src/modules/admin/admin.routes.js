const express = require('express');
const {
  getOverview,
  listUsers,
  getUserById,
  updateUserApproval,
} = require('./admin.controller');
const { authenticate, requireRole } = require('../../middleware/authMiddleware');

const router = express.Router();

// Every admin route requires an authenticated ADMIN session
router.use(authenticate, requireRole('ADMIN'));

router.get('/overview', getOverview);
router.get('/users', listUsers);
router.get('/users/:id', getUserById);
router.patch('/users/:id/approval', updateUserApproval);

module.exports = router;
