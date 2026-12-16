export const BASE_FARE = 50;
export const FARE_PER_KM = 12;
export const MAX_DISTANCE_KM = 250;

export function estimateFare(distance) {
  const km = Number(distance);
  if (!Number.isFinite(km) || km <= 0 || km > MAX_DISTANCE_KM) return null;
  return Math.round((BASE_FARE + km * FARE_PER_KM) * 100) / 100;
}

export const formatINR = (amount) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 0
}).format(Number(amount || 0));

export const formatDate = (value) => value
  ? new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  : '—';

export const titleCase = (value = '') => value.replaceAll('_', ' ').replace(/\b\w/g, (char) => char.toUpperCase());

export function nextRideStatus(status) {
  return ({
    accepted: 'driver_arriving',
    driver_arriving: 'in_progress',
    in_progress: 'completed'
  })[status] ?? null;
}

export function rideStatusLabel(status) {
  return ({
    requested: 'Finding a driver',
    accepted: 'Driver assigned',
    driver_arriving: 'Driver arriving',
    in_progress: 'On the way',
    completed: 'Completed',
    cancelled: 'Cancelled'
  })[status] ?? titleCase(status);
}
