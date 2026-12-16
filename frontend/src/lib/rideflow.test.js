import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateFare, nextRideStatus, rideStatusLabel, titleCase } from './rideflow.js';

test('estimateFare applies the published base and per-kilometre rate', () => {
  assert.equal(estimateFare(1), 62);
  assert.equal(estimateFare(12.5), 200);
  assert.equal(estimateFare(250), 3050);
});

test('estimateFare rejects missing, invalid and out-of-range distances', () => {
  for (const distance of ['', 0, -1, 250.1, 'not-a-distance', NaN, Infinity]) {
    assert.equal(estimateFare(distance), null);
  }
});

test('ride status transitions follow the database lifecycle', () => {
  assert.equal(nextRideStatus('accepted'), 'driver_arriving');
  assert.equal(nextRideStatus('driver_arriving'), 'in_progress');
  assert.equal(nextRideStatus('in_progress'), 'completed');
  assert.equal(nextRideStatus('requested'), null);
  assert.equal(nextRideStatus('completed'), null);
});

test('labels format persisted enum values for display', () => {
  assert.equal(titleCase('driver_arriving'), 'Driver Arriving');
  assert.equal(rideStatusLabel('driver_arriving'), 'Driver arriving');
  assert.equal(rideStatusLabel('requested'), 'Finding a driver');
});
