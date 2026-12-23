// Central error handler. Express recognises it by its four parameters.
function errorHandler(err, req, res, _next) {
  if (err.name === 'CastError' || err.name === 'ValidationError') {
    return res.status(400).json({ message: 'Invalid input' });
  }
  if (err.code === 11000) {
    return res.status(409).json({ message: 'Email is already registered' });
  }

  const status = err.status || err.statusCode || 500;

  if (status >= 500) {
    console.error(err);
    return res.status(status).json({ message: 'Internal server error' });
  }

  return res.status(status).json({ message: err.message });
}

module.exports = errorHandler;
