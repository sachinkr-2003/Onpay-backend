const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const env = {
  host: process.env.HOST || '0.0.0.0',
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  appName: process.env.APP_NAME || 'ONEPAY-API',
  publicUrl: process.env.PUBLIC_URL || 'https://onpay-backend.onrender.com',
  apiPrefix: process.env.API_PREFIX || '/api/v1',
  corsOrigin: process.env.CORS_ORIGIN || '*',
  jwtSecret: process.env.JWT_SECRET || 'onepay_dev_secret_key',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  refreshTokenDays: Number(process.env.REFRESH_TOKEN_DAYS) || 30,
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  rateLimitMax: Number(process.env.RATE_LIMIT_MAX) || 300,
  mongoUri: process.env.MONGO_URI || '',
  mongoDbName: process.env.MONGO_DB_NAME || 'onepay',
  seedDemoData: process.env.SEED_DEMO_DATA === 'true',
  useLocalStoreOnly: process.env.USE_LOCAL_STORE_ONLY === 'true',
  dataFile: path.resolve(__dirname, '..', process.env.DATA_FILE || './data/store.json'),
};

module.exports = env;
