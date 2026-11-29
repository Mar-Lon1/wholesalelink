const express = require('express');
const {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deactivateProduct,
  getMyProducts,
} = require('./products.controller');
const { authenticate, requireRole, requireApproved } = require('../../middleware/authMiddleware');

const router = express.Router();

// Public routes
router.get('/', getProducts);
router.get('/:id', getProductById);

// Wholesaler only routes (must be admin-approved to post/modify farm produce)
router.get('/my/listings', authenticate, requireRole('WHOLESALER'), getMyProducts);
router.post('/', authenticate, requireRole('WHOLESALER'), requireApproved, createProduct);
router.patch('/:id', authenticate, requireRole('WHOLESALER'), requireApproved, updateProduct);
router.delete('/:id', authenticate, requireRole('WHOLESALER'), requireApproved, deactivateProduct);

module.exports = router;
