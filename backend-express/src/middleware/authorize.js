import { asyncHandler } from '../utils/asyncHandler.js';
import { HttpError } from '../utils/httpError.js';

export const requireRole = (...roles) => asyncHandler(async (req, _res, next) => {
  const { data: profile, error } = await req.supabase
    .from('profiles')
    .select('id, full_name, phone, role')
    .eq('id', req.user.id)
    .single();

  if (error || !profile) throw new HttpError(403, 'Profile is unavailable for this account.');
  if (!roles.includes(profile.role)) throw new HttpError(403, 'You do not have permission to perform this action.');
  req.profile = profile;
  next();
});
