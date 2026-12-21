/*
 * Simulator adapter. Prints outbound SMS to the server log and reports them as delivered.
 * Used by default in development and always in tests. Tests can inject failures with
 * `adapter.failNext(n)` or `adapter.setAlwaysFail(true)` to exercise the retry worker.
 */
const crypto = require('crypto');
const { SmsAdapter } = require('./adapter');

class ConsoleSmsAdapter extends SmsAdapter {
  constructor({ quiet = false } = {}) {
    super('console');
    this.quiet = quiet;
    this.outbox = [];
    this.failures = 0;
    this.alwaysFail = false;
  }

  failNext(n = 1) {
    this.failures += n;
  }

  setAlwaysFail(v) {
    this.alwaysFail = Boolean(v);
  }

  async sendSms(to, message) {
    if (this.alwaysFail || this.failures > 0) {
      if (this.failures > 0) this.failures -= 1;
      throw new Error('Simulated gateway failure');
    }
    const gatewayMessageId = `SIM-${crypto.randomUUID()}`;
    this.outbox.push({ to, message, gatewayMessageId, at: new Date() });
    if (!this.quiet) console.log(`[sms:console] to ${to}: ${message}`);
    return { status: 'delivered', gatewayMessageId };
  }
}

module.exports = { ConsoleSmsAdapter };
