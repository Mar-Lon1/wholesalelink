const express = require('express');
const { createOrder, getOrders, getOrderById, updateOrderStatus, reorder } = require('./orders.controller');
const { authenticate, requireRole, requireApproved } = require('../../middleware/authMiddleware');

const router = express.Router();

router.post('/', authenticate, requireRole('RETAILER'), requireApproved, createOrder);
router.get('/', authenticate, getOrders);
router.get('/:id', authenticate, getOrderById);
router.patch('/:id/status', authenticate, requireApproved, updateOrderStatus);
router.post('/:id/reorder', authenticate, requireRole('RETAILER'), requireApproved, reorder);

module.exports = router;
