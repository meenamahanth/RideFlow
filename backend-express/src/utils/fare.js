import { env } from '../config/env.js';

// Demo-only pricing: distance is supplied by the caller. In production,
// calculate distance through a trusted routing provider on the server.
export function calculateEstimatedFare(distanceKm) {
  const distance = Number(distanceKm);
  if (!Number.isFinite(distance) || distance <= 0 || distance > env.MAX_RIDE_DISTANCE_KM) {
    return null;
  }
  return Number((env.RIDE_BASE_FARE + env.RIDE_FARE_PER_KM * distance).toFixed(2));
}
