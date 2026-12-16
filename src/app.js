const express = require('express');
const cors = require('cors');
const requestLogger = require('./middlewares/requestLogger');
const errorHandler = require('./middlewares/errorHandler');

const customersRouter = require('./routes/customers');
const paymentMethodsRouter = require('./routes/paymentMethods');
const chargesRouter = require('./routes/charges');
const refundsRouter = require('./routes/refunds');
const transactionsRouter = require('./routes/transactions');
const payoutsRouter = require('./routes/payouts');
const analyticsRouter = require('./routes/analytics');
const webhooksRouter = require('./routes/webhooks');

const { getOpenApiSpec } = require('./docs/openapi');
const { renderDocPage } = require('./docs/docPage');

const app = express();

// Base Middlewares
app.use(cors());
app.use(express.json());
app.use(requestLogger);

// Health Check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'payhub-api',
    timestamp: new Date().toISOString(),
    uptime_seconds: Math.floor(process.uptime()),
  });
});

// Interactive Documentation UI
app.get(['/', '/docs'], (req, res) => {
  res.setHeader('Content-Type', 'text/html');
  res.send(renderDocPage());
});

// OpenAPI 3.0 Raw JSON Specification
app.get('/api/openapi.json', (req, res) => {
  res.json(getOpenApiSpec());
});

// API Routes
app.use('/api/customers', customersRouter);
app.use('/api', paymentMethodsRouter);
app.use('/api/charges', chargesRouter);
app.use('/api/refunds', refundsRouter);
app.use('/api/transactions', transactionsRouter);
app.use('/api/payouts', payoutsRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/webhooks', webhooksRouter);

// 404 Handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: `The requested path '${req.originalUrl}' does not exist on this server. Visit /docs for the full API documentation.`,
    },
  });
});

// Centralized Error Handler
app.use(errorHandler);

module.exports = app;
