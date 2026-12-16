export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.details = details;
  }
}

export function assertSupabaseResult({ data, error }, message = 'Database operation failed') {
  if (error) {
    const status = error.code === 'PGRST116' ? 404 : 400;
    throw new HttpError(status, message, { code: error.code, hint: error.hint });
  }
  return data;
}
