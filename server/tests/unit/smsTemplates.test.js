const { render, MAX_LENGTH, AID, MAX_ATTEMPTS } = require('../../src/lib/smsTemplates');

// Longest values: county name, a 12-character report number, a long helpline.
const LONGEST = {
  reportId: 'GA-999999999',
  county: 'Canal/Pigi',
  code: 'WWWWWWWW',
  helpline: '+211 920 000 999',
  status: 'Awaiting',
  date: '30 Sept 2027',
  otp: '123456',
  payam: 'Nyainthokmalual',
  severity: 'not_given',
  text: 'x'.repeat(200),
};

describe('SMS templates (Appendix I, NFR9, NFR17)', () => {
  test.each(['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10'])(
    '%s fits in one 160-character SMS',
    (t) => {
      const body = render(t, LONGEST);
      expect(body.length).toBeLessThanOrEqual(MAX_LENGTH);
      expect(body.startsWith('Gel Abor')).toBe(true);
    }
  );

  test('T1 matches the proposal example for GA-1043', () => {
    expect(render('T1', { reportId: 'GA-1043', county: 'Twic East', code: 'HS3YZB3V' })).toBe(
      'Gel Abor: Report GA-1043 received by Twic East County. Code HS3Y-ZB3V. Keep it to check your report. A receipt is not a promise of aid.'
    );
  });

  test('confirmation and verified messages carry the aid statement and the code', () => {
    for (const t of ['T1', 'T2']) {
      const body = render(t, LONGEST);
      expect(body).toContain(AID);
      expect(body).toContain('WWWW-WWWW');
    }
  });

  test('T3 gives the helpline, T4 safety advice, T5 thanks', () => {
    expect(render('T3', LONGEST)).toContain('+211 920 000 999');
    expect(render('T4', LONGEST)).toContain('higher ground');
    expect(render('T5', LONGEST)).toContain('resolved');
  });

  test('T7 explains the FLOOD format', () => {
    expect(render('T7')).toContain('FLOOD KONGOR 3');
  });

  test('retry policy: full schedule for T1 to T5, two attempts for replies, none for codes', () => {
    expect(MAX_ATTEMPTS.T1).toBe(6);
    expect(MAX_ATTEMPTS.T6).toBe(2);
    expect(MAX_ATTEMPTS.T7).toBe(2);
    expect(MAX_ATTEMPTS.T8).toBe(1);
  });

  test('unknown template throws', () => {
    expect(() => render('T42')).toThrow();
  });
});
