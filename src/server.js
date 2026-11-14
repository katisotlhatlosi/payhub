require('dotenv').config();
const app = require('./app');

const PORT = process.env.PORT || 3000;

const server = app.listen(PORT, () => {
  console.log(`
======================================================
  PayHub Payment Processing REST API
======================================================
  * Server running at:       http://localhost:${PORT}
  * Interactive API Docs:    http://localhost:${PORT}/docs
  * Health Endpoint:         http://localhost:${PORT}/health
  * OpenAPI JSON Spec:       http://localhost:${PORT}/api/openapi.json
======================================================
  `);
});

// Graceful shutdown
function shutdown(signal) {
  console.log(`Received ${signal}. Shutting down gracefully...`);
  server.close(() => {
    console.log('HTTP server closed.');
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
