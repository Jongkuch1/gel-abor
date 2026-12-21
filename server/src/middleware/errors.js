const { ZodError } = require('zod');

class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const notFound = (msg = 'Not found') => new HttpError(404, msg, 'not_found');

function errorHandler(err, req, res, _next) {
  if (err instanceof ZodError) {
    return res.status(422).json({
      error: 'validation_error',
      message: err.issues[0] ? err.issues[0].message : 'Invalid input',
      issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  }
  if (err && err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'file_too_large', message: 'The file is too large.' });
  }
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'bad_json', message: 'Request body is not valid JSON.' });
  }
  const status = err.status && Number.isInteger(err.status) ? err.status : 500;
  if (status >= 500) console.error(err);
  return res.status(status).json({
    error:
      err.code && typeof err.code === 'string' && status < 500
        ? err.code
        : status >= 500
          ? 'server_error'
          : 'error',
    message: status >= 500 ? 'Something went wrong on the server.' : err.message,
  });
}

module.exports = { HttpError, notFound, errorHandler };
