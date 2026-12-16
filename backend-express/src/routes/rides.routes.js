import { Router } from 'express';
import { env } from '../config/env.js';
import { authenticate } from '../middleware/authenticate.js';
import { requireRole } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { HttpError } from '../utils/httpError.js';
import { calculateEstimatedFare } from '../utils/fare.js';
import { cancelRideSchema, createRideSchema, rideIdSchema, rideListSchema, updateRideStatusSchema } from './schemas.js';

const router = Router();
router.use(authenticate);

router.post('/', requireRole('rider'), validate(createRideSchema), asyncHandler(async (req, res) => {
  const { pickupAddress, dropoffAddress, estimatedDistanceKm } = req.validated.body;
  const estimatedFare = calculateEstimatedFare(estimatedDistanceKm);
  if (estimatedFare === null || estimatedDistanceKm > env.MAX_RIDE_DISTANCE_KM) {
    throw new HttpError(422, `estimatedDistanceKm must be greater than 0 and no more than ${env.MAX_RIDE_DISTANCE_KM}.`);
  }
  const { data, error } = await req.supabase.from('rides').insert({
    rider_id: req.user.id,
    pickup_address: pickupAddress,
    dropoff_address: dropoffAddress,
    estimated_distance_km: estimatedDistanceKm,
    estimated_fare: estimatedFare
  }).select('*').single();
  if (error) throw new HttpError(400, 'Ride could not be created.', { code: error.code });
  res.status(201).json({ message: 'Ride requested.', ride: data });
}));

router.get('/open', requireRole('driver', 'admin'), asyncHandler(async (req, res) => {
  const { data, error } = await req.supabase.from('rides')
    .select('id, pickup_address, dropoff_address, estimated_distance_km, estimated_fare, status, created_at')
    .eq('status', 'requested').is('driver_id', null).order('created_at', { ascending: true }).limit(100);
  if (error) throw new HttpError(400, 'Unable to load open rides.', { code: error.code });
  res.json({ rides: data });
}));

router.get('/', validate(rideListSchema), asyncHandler(async (req, res) => {
  const { page, limit, status } = req.validated.query;
  const start = (page - 1) * limit;
  let query = req.supabase.from('rides')
    .select('id, rider_id, driver_id, pickup_address, dropoff_address, estimated_distance_km, estimated_fare, final_fare, status, requested_at, accepted_at, started_at, completed_at, cancelled_at, created_at, updated_at', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(start, start + limit - 1);
  if (status) query = query.eq('status', status);
  const { data, error, count } = await query;
  if (error) throw new HttpError(400, 'Unable to load rides.', { code: error.code });
  res.json({ rides: data, pagination: { page, limit, total: count ?? 0, totalPages: Math.ceil((count ?? 0) / limit) } });
}));

router.get('/:id', validate(rideIdSchema), asyncHandler(async (req, res) => {
  const { data, error } = await req.supabase.from('rides').select('*').eq('id', req.validated.params.id).maybeSingle();
  if (error || !data) throw new HttpError(404, 'Ride not found or you do not have access to it.');
  res.json({ ride: data });
}));

router.post('/:id/accept', requireRole('driver'), validate(rideIdSchema), asyncHandler(async (req, res) => {
  const { data, error } = await req.supabase.rpc('accept_ride', { p_ride_id: req.validated.params.id });
  if (error) throw new HttpError(409, error.message);
  res.json({ message: 'Ride accepted.', ride: data });
}));

router.patch('/:id/status', requireRole('driver'), validate(updateRideStatusSchema), asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const { status, note } = req.validated.body;
  const { data, error } = await req.supabase.rpc('update_ride_status', {
    p_ride_id: id, p_new_status: status, p_note: note ?? null
  });
  if (error) throw new HttpError(409, error.message);
  res.json({ message: 'Ride status updated.', ride: data });
}));

router.post('/:id/cancel', validate(cancelRideSchema), asyncHandler(async (req, res) => {
  const { data, error } = await req.supabase.rpc('cancel_ride', {
    p_ride_id: req.validated.params.id,
    p_reason: req.validated.body.reason ?? null
  });
  if (error) throw new HttpError(409, error.message);
  res.json({ message: 'Ride cancelled.', ride: data });
}));

router.get('/:id/location', validate(rideIdSchema), asyncHandler(async (req, res) => {
  const { data: ride, error: rideError } = await req.supabase.from('rides')
    .select('id, driver_id, status').eq('id', req.validated.params.id).maybeSingle();
  if (rideError || !ride) throw new HttpError(404, 'Ride not found or you do not have access to it.');
  if (!ride.driver_id || !['accepted', 'driver_arriving', 'in_progress'].includes(ride.status)) {
    return res.json({ location: null, message: 'No live driver location is available for this ride.' });
  }
  const { data: location, error } = await req.supabase.from('driver_locations')
    .select('latitude, longitude, updated_at').eq('driver_id', ride.driver_id).maybeSingle();
  if (error) throw new HttpError(400, 'Unable to load driver location.', { code: error.code });
  res.json({ location });
}));

router.get('/:id/events', validate(rideIdSchema), asyncHandler(async (req, res) => {
  const { data, error } = await req.supabase.from('ride_events')
    .select('id, ride_id, actor_id, from_status, to_status, note, created_at')
    .eq('ride_id', req.validated.params.id).order('created_at', { ascending: true });
  if (error) throw new HttpError(400, 'Unable to load ride history.', { code: error.code });
  res.json({ events: data });
}));

export default router;
