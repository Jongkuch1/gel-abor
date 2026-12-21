const config = require('../config');
const { ConsoleSmsAdapter } = require('./consoleAdapter');

let adapter;

/** Returns the configured gateway adapter (a single instance per process). */
function getAdapter() {
  if (!adapter) {
    if (config.sms.provider === 'africastalking' && !config.isTest) {
      const { AfricasTalkingAdapter } = require('./africasTalkingAdapter');
      adapter = new AfricasTalkingAdapter({
        username: config.sms.atUsername,
        apiKey: config.sms.atApiKey,
        senderId: config.sms.atSenderId,
      });
    } else {
      adapter = new ConsoleSmsAdapter({ quiet: config.isTest });
    }
  }
  return adapter;
}

/** Replaces the adapter, for tests. */
function setAdapter(a) {
  adapter = a;
}

module.exports = { getAdapter, setAdapter };
