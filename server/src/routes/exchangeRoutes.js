import express from 'express';
import {
  createExchangeRequest,
  getMyExchanges,
  getExchangeById,
  updateExchangeStatus,
  getImpactSummary,
  addExchangeMessage,
  respondToPriceOffer,
  submitExchangeReview,
} from '../controllers/exchangeController.js';
import { protect, authorize } from '../middlewares/authMiddleware.js';

const router = express.Router();

// Public environmental metrics dashboard
router.get('/impact-summary', getImpactSummary);

// Protected routes
router.post('/', protect, authorize('utilizer', 'admin'), createExchangeRequest);
router.get('/my', protect, getMyExchanges);
router.get('/:id', protect, getExchangeById);
router.patch('/:id/status', protect, updateExchangeStatus);
router.post('/:id/messages', protect, addExchangeMessage);
router.patch('/:id/negotiate', protect, respondToPriceOffer);
router.post('/:id/review', protect, submitExchangeReview);

export default router;
