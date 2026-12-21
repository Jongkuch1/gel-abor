const express = require('express');
const helmet = require('helmet');
const config = require('./config');
const { query } = require('./db/pool');
const { errorHandler, notFound } = require('./middleware/errors');
const auth = require('./routes/auth');
const reports = require('./routes/reports');
const receipts = require('./routes/receipts');
const reporters = require('./routes/reporters');
const insights = require('./routes/insights');
const sitreps = require('./routes/sitreps');
const users = require('./routes/users');
const webhooks = require('./routes/webhooks');
const { healthRouter, adminRouter } = require('./routes/admin');

/** Builds the Express app. Each call returns a fresh app with its own rate limit counters. */
function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet());

  if (config.corsOrigin) {
    app.use((req, res, next) => {
      res.set('Access-Control-Allow-Origin', config.corsOrigin);
      res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
      res.set('Access-Control-Expose-Headers', 'X-Session-Token');
      if (req.method === 'OPTIONS') return res.sendStatus(204);
      return next();
    });
  }

  // Webhooks first: the gateway sends form-encoded bodies.
  app.use('/api/webhooks', webhooks.createRouter());
  // Path used in the proposal's API table.
  app.use('/webhooks', webhooks.createRouter());

  app.use(express.json({ limit: '100kb' }));

  app.get('/api/counties', async (req, res) => {
    const { rows } = await query('SELECT id, name, payams, status FROM counties ORDER BY name');
    res.json({ counties: rows });
  });

  app.use('/api/auth', auth.createRouter());
  app.use('/api/reports', reports.createRouter());
  app.use('/api/media', reports.createMediaRouter());
  app.use('/api/receipts', receipts.createRouter());
  app.use('/api/reporters', reporters.createRouter());
  app.use('/api/sitreps', sitreps.createRouter());
  app.use('/api/users', users.createRouter());
  app.use('/api/health', healthRouter());
  app.use('/api', insights.createRouter());
  app.use('/api', adminRouter());

  app.use('/api', (req, res, next) => next(notFound('No such API route')));
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
