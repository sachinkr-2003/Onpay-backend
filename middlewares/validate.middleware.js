const ApiError = require('../utils/ApiError');

function validate(validatorFn) {
  return (req, res, next) => {
    const errors = validatorFn(req.body, req.params, req.query);
    if (Array.isArray(errors) && errors.length > 0) {
      return next(new ApiError(400, 'Validation failed', errors));
    }
    return next();
  };
}

module.exports = validate;
