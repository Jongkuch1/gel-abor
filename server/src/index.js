const config = require('./config');
const { createApp } = require('./app');
const { startWorker } = require('./services/smsWorker');
const { getAdapter } = require('./sms');
const { systemEvent } = require('./services/audit');

const app = createApp();

app.listen(config.port, () => {
  console.log(`Gel Abor API listening on http://localhost:${config.port} (${config.env})`);
  console.log(`SMS provider: ${getAdapter().name}`);
  systemEvent('API', `API started (${config.env}, SMS provider ${getAdapter().name})`);
  if (config.sms.workerInline) {
    startWorker();
    console.log(`SMS worker running inside the API every ${config.sms.workerIntervalMs / 1000} s`);
  }
});
