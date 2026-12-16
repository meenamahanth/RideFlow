import { Router } from 'express';
import { createPublicSupabaseClient } from '../config/supabase.js';
import { authenticate } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { HttpError } from '../utils/httpError.js';
import { refreshSchema, signInSchema, signUpSchema, updateProfileSchema } from './schemas.js';

const router = Router();

function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email ?? null,
    email_confirmed_at: user.email_confirmed_at ?? null,
    created_at: user.created_at ?? null
  };
}

router.post('/signup', validate(signUpSchema), asyncHandler(async (req, res) => {
  const { email, password, fullName, phone } = req.validated.body;
  const supabase = createPublicSupabaseClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName, phone: phone ?? null } }
  });
  if (error) throw new HttpError(400, error.message);
  res.status(201).json({
    message: 'Account created. Confirm your email if email confirmation is enabled.',
    user: publicUser(data.user),
    session: data.session ? {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_at: data.session.expires_at,
      token_type: data.session.token_type
    } : null
  });
}));

router.post('/login', validate(signInSchema), asyncHandler(async (req, res) => {
  const { email, password } = req.validated.body;
  const supabase = createPublicSupabaseClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.session) throw new HttpError(401, 'Email or password is incorrect.');
  res.json({
    user: publicUser(data.user),
    session: {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_at: data.session.expires_at,
      token_type: data.session.token_type
    }
  });
}));

router.post('/refresh', validate(refreshSchema), asyncHandler(async (req, res) => {
  const supabase = createPublicSupabaseClient();
  const { data, error } = await supabase.auth.refreshSession({ refresh_token: req.validated.body.refreshToken });
  if (error || !data.session) throw new HttpError(401, 'Refresh token is invalid or expired. Please sign in again.');
  res.json({
    user: publicUser(data.user),
    session: {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_at: data.session.expires_at,
      token_type: data.session.token_type
    }
  });
}));

router.get('/me', authenticate, asyncHandler(async (req, res) => {
  const { data, error } = await req.supabase
    .from('profiles')
    .select('id, full_name, phone, role, created_at, updated_at')
    .eq('id', req.user.id)
    .single();
  if (error) throw new HttpError(404, 'Profile not found.');
  res.json({ user: publicUser(req.user), profile: data });
}));

router.patch('/me', authenticate, validate(updateProfileSchema), asyncHandler(async (req, res) => {
  const { fullName, phone } = req.validated.body;
  const updates = {};
  if (fullName !== undefined) updates.full_name = fullName;
  if (phone !== undefined) updates.phone = phone || null;
  const { data, error } = await req.supabase.from('profiles')
    .update(updates)
    .eq('id', req.user.id)
    .select('id, full_name, phone, role, created_at, updated_at')
    .single();
  if (error) throw new HttpError(400, 'Profile update failed.', { code: error.code });
  res.json({ message: 'Profile updated.', profile: data });
}));

export default router;
