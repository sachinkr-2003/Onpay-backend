const morgan = require('morgan');
const env = require('../config/env');

const format = env.nodeEnv === 'production' ? 'combined' : 'dev';
const requestLogger = morgan(format);

module.exports = requestLogger;
