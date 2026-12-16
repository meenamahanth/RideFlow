import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../src/app.js';
import { calculateEstimatedFare } from '../src/utils/fare.js';
import {
  createRideSchema,
  driverLocationSchema,
  refreshSchema,
  rideListSchema,
  signUpSchema,
  updateProfileSchema
} from '../src/routes/schemas.js';

const envelope = (body = {}, params = {}, query = {}) => ({ body, params, query });

test('GET /health returns service health', async () => {
  const response = await request(app).get('/health');
  assert.equal(response.status, 200);
  assert.equal(response.body.status, 'ok');
  assert.equal(response.body.service, 'rideflow-backend');
  assert.ok(response.body.timestamp);
});

test('GET / returns API entry point', async () => {
  const response = await request(app).get('/');
  assert.equal(response.status, 200);
  assert.equal(response.body.name, 'RideFlow Backend API');
  assert.equal(response.body.health, '/health');
});

test('unknown routes return a JSON 404', async () => {
  const response = await request(app).get('/does-not-exist');
  assert.equal(response.status, 404);
  assert.match(response.body.error.message, /Route not found/);
});

test('invalid JSON is returned as a client error', async () => {
  const response = await request(app)
    .post('/api/v1/auth/login')
    .set('Content-Type', 'application/json')
    .send('{bad json');
  assert.equal(response.status, 400);
  assert.equal(response.body.error.message, 'Request body contains invalid JSON.');
});

test('fare calculation uses the configured demo formula', () => {
  assert.equal(calculateEstimatedFare(10), 170);
  assert.equal(calculateEstimatedFare(0), null);
  assert.equal(calculateEstimatedFare(-1), null);
  assert.equal(calculateEstimatedFare(999), null);
  assert.equal(calculateEstimatedFare(Number.NaN), null);
});

test('sign-up validation requires a valid email, password and name', () => {
  assert.equal(signUpSchema.safeParse(envelope({
    email: 'rider@example.com', password: 'strong-pass-123', fullName: 'Test Rider'
  })).success, true);
  assert.equal(signUpSchema.safeParse(envelope({
    email: 'not-an-email', password: '123', fullName: 'T'
  })).success, false);
});

test('refresh validation rejects empty or missing refresh tokens', () => {
  assert.equal(refreshSchema.safeParse(envelope({ refreshToken: 'x'.repeat(40) })).success, true);
  assert.equal(refreshSchema.safeParse(envelope({ refreshToken: '' })).success, false);
});

test('profile update requires at least one permitted field', () => {
  assert.equal(updateProfileSchema.safeParse(envelope({ fullName: 'Updated Name' })).success, true);
  assert.equal(updateProfileSchema.safeParse(envelope({ phone: null })).success, true);
  assert.equal(updateProfileSchema.safeParse(envelope({})).success, false);
});

test('ride request validates user-entered distance and required addresses', () => {
  assert.equal(createRideSchema.safeParse(envelope({
    pickupAddress: 'Gudlavalleru Bus Stand',
    dropoffAddress: 'Vijayawada Railway Station',
    estimatedDistanceKm: 45
  })).success, true);
  assert.equal(createRideSchema.safeParse(envelope({
    pickupAddress: 'A', dropoffAddress: 'B', estimatedDistanceKm: -2
  })).success, false);
});

test('driver coordinates must remain within geographic ranges', () => {
  assert.equal(driverLocationSchema.safeParse(envelope({ latitude: 16.5, longitude: 80.6 })).success, true);
  assert.equal(driverLocationSchema.safeParse(envelope({ latitude: 91, longitude: 80.6 })).success, false);
  assert.equal(driverLocationSchema.safeParse(envelope({ latitude: 16.5, longitude: 181 })).success, false);
});

test('ride list pagination defaults and bounds are enforced', () => {
  const parsed = rideListSchema.safeParse(envelope({}, {}, {}));
  assert.equal(parsed.success, true);
  assert.deepEqual(parsed.data.query, { page: 1, limit: 20 });
  assert.equal(rideListSchema.safeParse(envelope({}, {}, { page: '0' })).success, false);
  assert.equal(rideListSchema.safeParse(envelope({}, {}, { limit: '101' })).success, false);
});
