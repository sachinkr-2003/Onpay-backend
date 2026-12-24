const env = require('./config/env');
const { initDatabase, closeDatabase } = require('./config/db');
const app = require('./app');

async function startServer() {
  await initDatabase();

  const server = app.listen(env.port, env.host, () => {
    console.log(`[${env.appName}] Server running in ${env.nodeEnv} mode on port ${env.port}`);
    console.log(`[${env.appName}] Base API URL: http://${env.host}:${env.port}${env.apiPrefix}`);
  });

  const shutdown = async (signal) => {
    console.log(`\n[${env.appName}] ${signal} received. Shutting down gracefully...`);
    await closeDatabase();
    server.close(() => {
      console.log(`[${env.appName}] HTTP server closed.`);
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
