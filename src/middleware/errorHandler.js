// Central error handler. Express recognises it by its four parameters.
function errorHandler(err, req, res, _next) {
  const status = err.status || err.statusCode || 500;

  if (status >= 500) {
    console.error(err);
  }

  res.status(status).json({
    message: err.message,
    stack: err.stack,
  });
}

module.exports = errorHandler;
