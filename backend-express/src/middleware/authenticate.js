import { createUserSupabaseClient } from '../config/supabase.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { HttpError } from '../utils/httpError.js';

export const authenticate = asyncHandler(async (req, _res, next) => {
  const header = req.get('authorization') || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) throw new HttpError(401, 'A valid Bearer access token is required.');

  const accessToken = match[1].trim();
  const supabase = createUserSupabaseClient(accessToken);
  const { data, error } = await supabase.auth.getUser(accessToken);
  if (error || !data?.user) throw new HttpError(401, 'Invalid or expired access token.');

  req.user = data.user;
  req.supabase = supabase;
  next();
});
