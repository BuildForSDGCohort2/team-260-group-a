const { validationResult } = require("express-validator");

// Goes after the checks: stops the request if any of them failed.
module.exports = function (req, res, next) {
  const errors = validationResult(req);
  if (errors.isEmpty()) return next();
  // Leave out the submitted value, so a password is never sent back.
  res.status(400).json({ errors: errors.array().map(({ msg, path }) => ({ msg, path })) });
};
