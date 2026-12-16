import { HttpError } from '../utils/httpError.js';

export const validate = (schema) => (req, _res, next) => {
  const result = schema.safeParse({ body: req.body ?? {}, params: req.params, query: req.query });
  if (!result.success) {
    next(new HttpError(422, 'Request validation failed.', result.error.issues.map((issue) => ({
      path: issue.path.join('.'), message: issue.message
    }))));
    return;
  }
  req.validated = result.data;
  next();
};
