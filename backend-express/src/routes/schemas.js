import { z } from 'zod';

const uuid = z.string().uuid();
const phone = z.string().trim().min(7).max(20).optional();
const empty = z.object({});

export const signUpSchema = z.object({
  body: z.object({
    email: z.string().trim().email().max(254),
    password: z.string().min(8).max(128),
    fullName: z.string().trim().min(2).max(100),
    phone
  }), params: empty, query: empty
});

export const signInSchema = z.object({
  body: z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(128) }),
  params: empty, query: empty
});

export const refreshSchema = z.object({
  body: z.object({ refreshToken: z.string().min(20).max(4096) }),
  params: empty, query: empty
});

export const updateProfileSchema = z.object({
  body: z.object({
    fullName: z.string().trim().min(2).max(100).optional(),
    phone: z.union([z.string().trim().min(7).max(20), z.literal(''), z.null()]).optional()
  }).refine((value) => Object.keys(value).length > 0, 'At least one profile field is required.'),
  params: empty, query: empty
});

export const applyDriverSchema = z.object({
  body: z.object({
    licenseNumber: z.string().trim().min(4).max(40),
    vehicleMake: z.string().trim().min(2).max(60),
    vehicleModel: z.string().trim().min(1).max(60),
    vehicleColor: z.string().trim().min(2).max(40),
    plateNumber: z.string().trim().min(4).max(20)
  }), params: empty, query: empty
});

export const createRideSchema = z.object({
  body: z.object({
    pickupAddress: z.string().trim().min(5).max(300),
    dropoffAddress: z.string().trim().min(5).max(300),
    estimatedDistanceKm: z.coerce.number().positive().finite()
  }), params: empty, query: empty
});

export const rideIdSchema = z.object({
  body: empty, params: z.object({ id: uuid }), query: empty
});

export const updateRideStatusSchema = z.object({
  body: z.object({
    status: z.enum(['driver_arriving', 'in_progress', 'completed']),
    note: z.string().trim().max(300).optional()
  }), params: z.object({ id: uuid }), query: empty
});

export const cancelRideSchema = z.object({
  body: z.object({ reason: z.string().trim().max(300).optional() }),
  params: z.object({ id: uuid }), query: empty
});

export const reviewDriverSchema = z.object({
  body: z.object({ approved: z.boolean() }),
  params: z.object({ driverId: uuid }), query: empty
});

export const availabilitySchema = z.object({
  body: z.object({ available: z.boolean() }), params: empty, query: empty
});

export const driverLocationSchema = z.object({
  body: z.object({
    latitude: z.coerce.number().min(-90).max(90).finite(),
    longitude: z.coerce.number().min(-180).max(180).finite()
  }), params: empty, query: empty
});

export const rideListSchema = z.object({
  body: empty,
  params: empty,
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.enum(['requested', 'accepted', 'driver_arriving', 'in_progress', 'completed', 'cancelled']).optional()
  })
});

export const adminDriverListSchema = z.object({
  body: empty, params: empty,
  query: z.object({ status: z.enum(['pending', 'approved', 'rejected']).optional() })
});
