const config = require('./config');
const { createApp } = require('./app');
const { startWorker } = require('./services/smsWorker');
const { getAdapter } = require('./sms');
const { startDemo } = require('./services/demo');
const { systemEvent } = require('./services/audit');

async function start() {
  // Tables and sample data must be in place before the first visitor.
  if (config.demoMode) await startDemo();
  createApp().listen(config.port, onListening);
}

function onListening() {
  console.log(`Gel Abor API listening on http://localhost:${config.port} (${config.env})`);
  console.log(`SMS provider: ${getAdapter().name}`);
  systemEvent('API', `API started (${config.env}, SMS provider ${getAdapter().name})`);
  if (config.sms.workerInline) {
    startWorker();
    console.log(`SMS worker running inside the API every ${config.sms.workerIntervalMs / 1000} s`);
  }
}

start().catch((err) => {
  console.error(err);
  process.exit(1);
});
