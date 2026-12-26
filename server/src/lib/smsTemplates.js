/*
 * Outbound SMS templates T1 to T9 (proposal Appendix I) plus T10, the alert to county staff. Each English template must fit
 * in one 160-character SMS with the longest values; tests/unit/smsTemplates.test.js checks this.
 */
const { formatCode } = require('./verificationCode');

const MAX_LENGTH = 160;
const AID = 'A receipt is not a promise of aid.';

const STATUS_WORD = {
  Awaiting: 'awaiting verification',
  Verified: 'verified',
  'Help sent': 'help sent',
  Resolved: 'resolved',
  Rejected: 'not verified',
};

const templates = {
  T1: ({ reportId, county, code }) =>
    `Gel Abor: Report ${reportId} received by ${county} County. Code ${formatCode(code)}. Keep it to check your report. ${AID}`,
  T2: ({ reportId, code }) =>
    `Gel Abor: Report ${reportId} was verified by the county. Code ${formatCode(code)}. ${AID}`,
  T3: ({ reportId, code, helpline }) =>
    `Gel Abor: Report ${reportId} could not be verified. If this is wrong, call ${helpline}. Code ${formatCode(code)}.`,
  T4: ({ reportId, code }) =>
    `Gel Abor: Help is being organised for report ${reportId}. Code ${formatCode(code)}. Stay safe and move to higher ground if water rises.`,
  T5: ({ reportId, code }) =>
    `Gel Abor: Report ${reportId} is marked resolved. Code ${formatCode(code)}. Thank you for reporting. Report again if water rises.`,
  T6: ({ reportId, status, date, code }) =>
    `Gel Abor: Report ${reportId} is ${STATUS_WORD[status] || status} since ${date}. Code ${formatCode(code)}.`,
  T7: () =>
    'Gel Abor: To report a flood send FLOOD, your payam, a number 1 to 4 for how serious, then what you see. Example: FLOOD KONGOR 3 water near homes',
  T8: ({ otp }) =>
    `Gel Abor: Your one-time code is ${otp}. It expires in 10 minutes. Do not share it.`,
  T9: ({ county, text }) => `Gel Abor notice from ${county} County: ${String(text).slice(0, 100)}`,
  // To county (or state) staff. Never names the reporter or shows their number.
  T10: ({ reportId, payam, county, severity }) =>
    `Gel Abor: New flood report ${reportId}. ${!payam || payam === 'not given' ? '' : `${payam}, `}${county} County. Severity: ${!severity || severity === 'not_given' ? 'not given' : severity}. Sign in to check it.`,
};

/** Retry policy per template (proposal Table 3.15): total attempts including the first. */
const MAX_ATTEMPTS = { T1: 6, T2: 6, T3: 6, T4: 6, T5: 6, T6: 2, T7: 2, T8: 1, T9: 6, T10: 6 };

function render(template, values) {
  const fn = templates[template];
  if (!fn) throw new Error(`Unknown SMS template ${template}`);
  return fn(values || {});
}

/** Reply used when an inbound STATUS message matches nothing. */
const NOT_FOUND_REPLY = 'Gel Abor: We have no report with that number or code from this phone.';

module.exports = { templates, render, MAX_LENGTH, MAX_ATTEMPTS, AID, STATUS_WORD, NOT_FOUND_REPLY };
