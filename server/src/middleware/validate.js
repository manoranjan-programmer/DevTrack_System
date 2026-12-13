import { ApiError } from '../utils/ApiError.js';

function parseWithSchema(schema, value, onSuccess) {
  const result = schema.safeParse(value);

  if (!result.success) {
    throw new ApiError(
      400,
      'Request validation failed',
      result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    );
  }

  onSuccess(result.data);
}

function validate(schema, source, assignParsedValue) {
  return (request, _response, next) => {
    try {
      parseWithSchema(schema, request[source], (value) => {
        if (assignParsedValue) request[assignParsedValue] = value;
      });
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function validateBody(schema) {
  return validate(schema, 'body', 'validatedBody');
}

export function validateQuery(schema) {
  return validate(schema, 'query', 'validatedQuery');
}

export function validateParams(schema) {
  return validate(schema, 'params');
}
