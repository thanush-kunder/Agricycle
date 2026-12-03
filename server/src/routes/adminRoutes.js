import express from 'express';
import {
  getAdminOverview,
  getAllUsersAdmin,
  updateUserAdminStatus,
  getAllListingsAdmin,
  flagListingAdmin,
  getAllExchangesAdmin,
} from '../controllers/adminController.js';
import { protect, authorize } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.use(protect, authorize('admin'));

router.get('/overview', getAdminOverview);
router.get('/users', getAllUsersAdmin);
router.patch('/users/:id/status', updateUserAdminStatus);
router.get('/listings', getAllListingsAdmin);
router.patch('/listings/:id/flag', flagListingAdmin);
router.get('/exchanges', getAllExchangesAdmin);

export default router;
