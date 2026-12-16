import { HttpError } from '../utils/httpError.js';

export function notFound(req, res) {
  res.status(404).json({ error: { message: `Route not found: ${req.method} ${req.originalUrl}` } });
}

// Express 5 forwards rejected async handlers and parser/CORS errors here.
export function errorHandler(err, _req, res, _next) {
  if (res.headersSent) return;

  let status = err instanceof HttpError ? err.status : 500;
  let message = err instanceof HttpError ? err.message : 'An unexpected server error occurred.';

  if (err?.type === 'entity.parse.failed') {
    status = 400;
    message = 'Request body contains invalid JSON.';
  } else if (err?.type === 'entity.too.large') {
    status = 413;
    message = 'Request body is too large. Maximum size is 1 MB.';
  } else if (err?.message === 'Origin is not allowed by CORS') {
    status = 403;
    message = 'This origin is not allowed to access the API.';
  }

  if (status >= 500) console.error(err);
  res.status(status).json({
    error: {
      message,
      ...(err instanceof HttpError && err.details ? { details: err.details } : {})
    }
  });
}
