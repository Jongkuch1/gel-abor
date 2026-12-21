/* Runs the SMS retry worker as its own process: npm run worker */
const config = require('./config');
const { startWorker } = require('./services/smsWorker');
const { getAdapter } = require('./sms');

startWorker(config.sms.workerIntervalMs);
console.log(
  `SMS worker started (${getAdapter().name}), checking every ${config.sms.workerIntervalMs / 1000} s`
);
setInterval(() => {}, 1 << 30);
