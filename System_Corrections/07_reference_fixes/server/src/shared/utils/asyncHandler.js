// Express 5 forwards rejected promises automatically, but this wrapper keeps
// controllers explicit and works if a handler returns a non-promise.
export function asyncHandler(handler) {
  return function wrapped(req, res, next) {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}
