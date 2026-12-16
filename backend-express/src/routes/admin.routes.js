import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { requireRole } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { HttpError } from '../utils/httpError.js';
import { adminDriverListSchema, reviewDriverSchema } from './schemas.js';

const router = Router();
router.use(authenticate, requireRole('admin'));

router.get('/dashboard', asyncHandler(async (req, res) => {
  const db = req.supabase;
  const [users, rides, pendingDrivers, approvedDrivers, completedRides] = await Promise.all([
    db.from('profiles').select('id', { count: 'exact', head: true }),
    db.from('rides').select('id', { count: 'exact', head: true }),
    db.from('drivers').select('id', { count: 'exact', head: true }).eq('approval_status', 'pending'),
    db.from('drivers').select('id', { count: 'exact', head: true }).eq('approval_status', 'approved'),
    db.from('rides').select('id', { count: 'exact', head: true }).eq('status', 'completed')
  ]);
  const failed = [users, rides, pendingDrivers, approvedDrivers, completedRides].find((result) => result.error);
  if (failed) throw new HttpError(400, 'Unable to load admin dashboard metrics.', { code: failed.error.code });
  res.json({ metrics: {
    totalUsers: users.count ?? 0,
    totalRides: rides.count ?? 0,
    pendingDriverApplications: pendingDrivers.count ?? 0,
    approvedDrivers: approvedDrivers.count ?? 0,
    completedRides: completedRides.count ?? 0
  } });
}));

router.get('/drivers', validate(adminDriverListSchema), asyncHandler(async (req, res) => {
  let query = req.supabase.from('drivers')
    .select('id, license_number, vehicle_make, vehicle_model, vehicle_color, plate_number, approval_status, availability_status, created_at, profile:profiles!drivers_id_fkey(full_name, phone)')
    .order('created_at', { ascending: false });
  if (req.validated.query.status) query = query.eq('approval_status', req.validated.query.status);
  const { data, error } = await query;
  if (error) throw new HttpError(400, 'Unable to load driver applications.', { code: error.code });
  res.json({ applications: data });
}));

router.get('/drivers/pending', asyncHandler(async (req, res) => {
  const { data, error } = await req.supabase.from('drivers')
    .select('id, license_number, vehicle_make, vehicle_model, vehicle_color, plate_number, approval_status, created_at, profile:profiles!drivers_id_fkey(full_name, phone)')
    .eq('approval_status', 'pending').order('created_at', { ascending: true });
  if (error) throw new HttpError(400, 'Unable to load pending driver applications.', { code: error.code });
  res.json({ applications: data });
}));

router.patch('/drivers/:driverId/review', validate(reviewDriverSchema), asyncHandler(async (req, res) => {
  const { data, error } = await req.supabase.rpc('review_driver_application', {
    p_driver_id: req.validated.params.driverId,
    p_approved: req.validated.body.approved
  });
  if (error) throw new HttpError(409, error.message);
  res.json({ message: req.validated.body.approved ? 'Driver approved.' : 'Driver application rejected.', application: data });
}));

export default router;
