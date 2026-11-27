const notFound = (req, res, next) => {
  const error = new Error(`Not Found - ${req.originalUrl}`);
  res.status(404);
  next(error);
};

const errorHandler = (err, req, res, next) => {
  let statusCode = res.statusCode === 200 ? 500 : res.statusCode;
  let message = err.message;

  // NOTE: checking for invalid ObjectId moved to it's own middleware
  // See README for further info.

  // FIX (BUG-15/17/18/22/27): errors raised by Express, body-parser and Mongoose used to reach the
  // client as 500s carrying internal messages ("User validation failed: name: Path `name`...",
  // "E11000 duplicate key ..."). They are input problems, so answer 4xx in plain language.
  if (err.status && err.status >= 400 && err.status < 500) {
    statusCode = err.status; // e.g. body-parser (malformed JSON) or express.static (404)
    if (err.type === 'entity.parse.failed') message = 'Request body is not valid JSON';
  } else if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid value for ${err.path}`;
  } else if (err.name === 'ValidationError') {
    statusCode = 400;
    message = `Missing or invalid fields: ${Object.keys(err.errors).join(', ')}`;
  } else if (err.code === 11000) {
    statusCode = 400;
    message = `${Object.keys(err.keyValue || { value: 1 }).join(', ')} is already in use`;
  }

  if (statusCode >= 500) {
    console.error(err);
    if (process.env.NODE_ENV === 'production') message = 'Internal server error';
  }

  res.status(statusCode).json({
    message: message,
    stack: process.env.NODE_ENV === 'production' ? null : err.stack,
  });
};

export { notFound, errorHandler };
