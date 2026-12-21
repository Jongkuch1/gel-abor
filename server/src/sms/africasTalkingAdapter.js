/*
 * Africa's Talking adapter, using the official `africastalking` package.
 * Sandbox: AT_USERNAME=sandbox and the sandbox API key from https://account.africastalking.com.
 */
const AfricasTalking = require('africastalking');
const { SmsAdapter } = require('./adapter');

class AfricasTalkingAdapter extends SmsAdapter {
  constructor({ username, apiKey, senderId }) {
    super('africastalking');
    if (!apiKey) throw new Error('AT_API_KEY is required when SMS_PROVIDER=africastalking');
    this.client = AfricasTalking({ username, apiKey });
    this.senderId = senderId || undefined;
    this.username = username;
  }

  async sendSms(to, message) {
    const options = { to: [to], message };
    if (this.senderId) options.from = this.senderId;
    const res = await this.client.SMS.send(options);
    const recipient =
      res &&
      res.SMSMessageData &&
      res.SMSMessageData.Recipients &&
      res.SMSMessageData.Recipients[0];
    if (!recipient) {
      throw new Error(
        `Africa's Talking returned no recipient: ${JSON.stringify(res && res.SMSMessageData)}`
      );
    }
    // statusCode 100 (Processed), 101 (Sent), 102 (Queued) are accepted; everything else failed.
    if (![100, 101, 102].includes(Number(recipient.statusCode))) {
      throw new Error(
        `Africa's Talking rejected the message: ${recipient.status} (${recipient.statusCode})`
      );
    }
    return { status: 'sent', gatewayMessageId: recipient.messageId };
  }
}

module.exports = { AfricasTalkingAdapter };
