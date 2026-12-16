import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { requireRole } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { HttpError } from '../utils/httpError.js';
import { applyDriverSchema, availabilitySchema, driverLocationSchema } from './schemas.js';

const router = Router();
router.use(authenticate);

router.post('/apply', requireRole('rider'), validate(applyDriverSchema), asyncHandler(async (req, res) => {
  const { licenseNumber, vehicleMake, vehicleModel, vehicleColor, plateNumber } = req.validated.body;
  const { data, error } = await req.supabase.from('drivers').insert({
    id: req.user.id,
    license_number: licenseNumber,
    vehicle_make: vehicleMake,
    vehicle_model: vehicleModel,
    vehicle_color: vehicleColor,
    plate_number: plateNumber
  }).select('id, approval_status, availability_status, created_at').single();
  if (error) {
    if (error.code === '23505') throw new HttpError(409, 'A driver application already exists or the license/plate number is already registered.');
    throw new HttpError(400, 'Driver application could not be submitted.', { code: error.code });
  }
  res.status(201).json({ message: 'Driver application submitted for review.', application: data });
}));

router.patch('/availability', requireRole('driver'), validate(availabilitySchema), asyncHandler(async (req, res) => {
  const { data, error } = await req.supabase.rpc('set_driver_availability', {
    p_available: req.validated.body.available
  });
  if (error) throw new HttpError(409, error.message);
  res.json({ message: 'Driver availability updated.', driver: data });
}));

router.put('/location', requireRole('driver'), validate(driverLocationSchema), asyncHandler(async (req, res) => {
  const { latitude, longitude } = req.validated.body;
  const { data, error } = await req.supabase.rpc('update_driver_location', {
    p_latitude: latitude,
    p_longitude: longitude
  });
  if (error) throw new HttpError(409, error.message);
  res.json({ message: 'Driver location updated.', location: data });
}));

router.get('/me', requireRole('driver', 'admin', 'rider'), asyncHandler(async (req, res) => {
  const { data, error } = await req.supabase.from('drivers')
    .select('id, approval_status, availability_status, vehicle_make, vehicle_model, vehicle_color, plate_number, created_at, updated_at')
    .eq('id', req.user.id).maybeSingle();
  if (error) throw new HttpError(400, 'Unable to load driver application.', { code: error.code });
  res.json({ application: data });
}));

export default router;
