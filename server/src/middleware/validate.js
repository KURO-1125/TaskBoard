const { validationResult } = require('express-validator');

/**
 * Runs any express-validator chains attached to the route and responds
 * 400 with a structured error list if any fail.
 */
const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (errors.isEmpty()) return next();
  const formatted = errors.array().map((e) => ({ field: e.path || e.param, message: e.msg }));
  return res.status(400).json({ message: 'Validation failed', errors: formatted });
};

module.exports = validate;
