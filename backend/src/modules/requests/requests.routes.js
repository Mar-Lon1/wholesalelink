const express = require('express');
const {
  createRequest,
  getMyRequests,
  getOpenRequests,
  getRequestById,
  updateRequest,
  cancelRequest,
  submitOffer,
  getMyOffers,
  updateOffer,
  withdrawOffer,
  addOfferMessage,
  rejectOffer,
  acceptOffer,
} = require('./requests.controller');
const { authenticate, requireRole, requireApproved } = require('../../middleware/authMiddleware');

const router = express.Router();

// All request/offer routes require authentication
router.use(authenticate);

// Vendor ("Request Produce") routes — verified RETAILERs only
router.get('/my', requireRole('RETAILER'), getMyRequests);
router.post('/', requireRole('RETAILER'), requireApproved, createRequest);

// Farmer ("Buyer Requests" & "My Offers") routes — verified WHOLESALERs only
router.get('/open', requireRole('WHOLESALER', 'ADMIN'), requireApproved, getOpenRequests);
router.get('/offers/my', requireRole('WHOLESALER'), getMyOffers);
router.patch('/offers/:offerId', requireRole('WHOLESALER'), requireApproved, updateOffer);
router.patch('/offers/:offerId/withdraw', requireRole('WHOLESALER'), requireApproved, withdrawOffer);

// Offer negotiation & vendor acceptance/rejection
router.post('/offers/:offerId/messages', requireApproved, addOfferMessage);
router.patch('/offers/:offerId/reject', requireRole('RETAILER'), requireApproved, rejectOffer);
router.post('/offers/:offerId/accept', requireRole('RETAILER'), requireApproved, acceptOffer);

// Single request detail, edit, cancel, and offer submission
router.get('/:id', getRequestById);
router.patch('/:id', requireRole('RETAILER'), requireApproved, updateRequest);
router.patch('/:id/cancel', requireRole('RETAILER'), requireApproved, cancelRequest);
router.post('/:id/offers', requireRole('WHOLESALER'), requireApproved, submitOffer);

module.exports = router;
