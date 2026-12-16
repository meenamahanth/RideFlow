import { Router } from 'express';
import authRoutes from './auth.routes.js';
import driverRoutes from './drivers.routes.js';
import rideRoutes from './rides.routes.js';
import adminRoutes from './admin.routes.js';

const router = Router();
router.use('/auth', authRoutes);
router.use('/drivers', driverRoutes);
router.use('/rides', rideRoutes);
router.use('/admin', adminRoutes);
export default router;
