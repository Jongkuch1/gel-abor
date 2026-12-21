/*
 * Gateway adapter (proposal section 3.6.1, NFR13). Every telecom call goes through these
 * five functions, so another provider can replace Africa's Talking without touching the
 * rest of the system:
 *
 *   sendSms(to, message)          -> Promise<{ status: 'sent' | 'delivered', gatewayMessageId }>
 *   parseInboundSms(body)         -> { id, from, to, text, date }
 *   ussdResponse(text, { end })   -> string body for the USSD gateway
 *   voiceResponse(actions)        -> XML string for the voice gateway
 *   parseDeliveryReport(body)     -> { gatewayMessageId, status: 'delivered' | 'failed' | 'sent', reason }
 *
 * The base class implements the parsing and response helpers using Africa's Talking
 * formats, which the simulator also uses.
 */

function escapeXml(s) {
  return String(s).replace(
    /[<>&'"]/g,
    (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]
  );
}

function promptXml(prompt) {
  if (!prompt) return '';
  if (prompt.play) return `<Play url="${escapeXml(prompt.play)}"/>`;
  return `<Say voice="en-US-Standard-C">${escapeXml(prompt.say)}</Say>`;
}

class SmsAdapter {
  constructor(name) {
    this.name = name;
  }

  async sendSms(_to, _message) {
    throw new Error('sendSms not implemented');
  }

  parseInboundSms(body = {}) {
    return {
      id: body.id ? String(body.id) : null,
      from: body.from ? String(body.from) : null,
      to: body.to ? String(body.to) : null,
      text: String(body.text || '').trim(),
      date: body.date || null,
    };
  }

  ussdResponse(text, { end = false } = {}) {
    return `${end ? 'END' : 'CON'} ${text}`;
  }

  /**
   * actions: array of
   *   { say } | { play } |
   *   { getDigits: { prompt, numDigits, timeout, callbackUrl } } |
   *   { record: { prompt, maxLength, callbackUrl } } |
   *   { redirect: url }
   */
  voiceResponse(actions) {
    const parts = actions.map((a) => {
      if (a.say || a.play) return promptXml(a);
      if (a.redirect) return `<Redirect>${escapeXml(a.redirect)}</Redirect>`;
      if (a.getDigits) {
        const g = a.getDigits;
        return `<GetDigits timeout="${g.timeout || 10}" numDigits="${g.numDigits || 1}"${
          g.callbackUrl ? ` callbackUrl="${escapeXml(g.callbackUrl)}"` : ''
        }>${promptXml(g.prompt)}</GetDigits>`;
      }
      if (a.record) {
        const r = a.record;
        return `<Record finishOnKey="#" maxLength="${r.maxLength || 120}" trimSilence="true" playBeep="true"${
          r.callbackUrl ? ` callbackUrl="${escapeXml(r.callbackUrl)}"` : ''
        }>${promptXml(r.prompt)}</Record>`;
      }
      return '';
    });
    return `<?xml version="1.0" encoding="UTF-8"?><Response>${parts.join('')}</Response>`;
  }

  parseDeliveryReport(body = {}) {
    const s = String(body.status || '').toLowerCase();
    let status = 'sent';
    if (s === 'success') status = 'delivered';
    else if (s === 'failed' || s === 'rejected') status = 'failed';
    return {
      gatewayMessageId: body.id ? String(body.id) : null,
      status,
      reason: body.failureReason || null,
    };
  }
}

module.exports = { SmsAdapter, escapeXml };
