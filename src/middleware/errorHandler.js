/**
 * Global error handler middleware
 */
export const errorHandler = (err, req, res, next) => {
  console.error('Error:', err);

  // Default error
  let status = err.status || err.statusCode || 500;
  let message = err.message || 'Internal server error';

  // Firebase errors
  if (err.code) {
    switch (err.code) {
      case 'auth/argument-error':
      case 'auth/invalid-credential':
        status = 401;
        message = 'Invalid authentication credentials';
        break;
      case 'permission-denied':
        status = 403;
        message = 'Permission denied';
        break;
      case 'not-found':
        status = 404;
        message = 'Resource not found';
        break;
      default:
        if (err.code.startsWith('auth/')) {
          status = 401;
        }
    }
  }

  // Validation errors
  if (err.errors) {
    status = 400;
    message = 'Validation error';
  }

  res.status(status).json({
    error: message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack, details: err }),
  });
};

/**
 * Async handler wrapper to catch errors in async route handlers
 */
export const asyncHandler = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};
