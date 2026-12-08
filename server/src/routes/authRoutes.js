import express from 'express';
import {
  registerUser,
  loginUser,
  getMe,
  updateProfile,
  forgotPassword,
  resetPassword,
  reverseGeocodeLocation,
} from '../controllers/authController.js';
import { protect } from '../middlewares/authMiddleware.js';

const router = express.Router();

// Public routes
router.post('/register', registerUser);
router.post('/login', loginUser);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);
router.get('/reverse-geocode', reverseGeocodeLocation);

// Protected routes (Requires Authorization: Bearer <token>)
router.get('/me', protect, getMe);
router.put('/profile', protect, updateProfile);

export default router;
