const {
  normalisePhone,
  encryptPhone,
  decryptPhone,
  hashPhone,
  maskPhone,
  displayName,
} = require('../../src/lib/phone');
const { nextAttemptAt, RETRY_SCHEDULE_MS } = require('../../src/services/smsWorker');
const { SmsAdapter } = require('../../src/sms/adapter');
const { buildSitrep } = require('../../src/lib/sitrep');

describe('phone numbers (NFR7)', () => {
  test('normalises South Sudan formats to E.164', () => {
    expect(normalisePhone('+211 92 000 0001')).toBe('+211920000001');
    expect(normalisePhone('0920000001')).toBe('+211920000001');
    expect(normalisePhone('211920000001')).toBe('+211920000001');
    expect(normalisePhone('00211920000001')).toBe('+211920000001');
    expect(normalisePhone('hello')).toBeNull();
  });

  test('encrypts with a random IV and decrypts back', () => {
    const a = encryptPhone('+211920000001');
    const b = encryptPhone('+211920000001');
    expect(a.equals(b)).toBe(false);
    expect(decryptPhone(a)).toBe('+211920000001');
  });

  test('keyed hash is stable; masking shows only the last three digits', () => {
    expect(hashPhone('+211920000001')).toHaveLength(64);
    expect(hashPhone('+211920000001')).toBe(hashPhone('+211920000001'));
    expect(maskPhone('001')).toBe('••• ••• 001');
    expect(displayName('Nyandeng Akech', '001')).toBe('Nyandeng A.');
    expect(displayName(null, '001')).toBe('••• ••• 001');
  });
});

describe('SMS retry schedule (NFR4, TC27)', () => {
  const first = new Date('2026-12-01T08:00:00Z');
  const mins = (d) => (d - first) / 60000;

  test('retries at 2 min, 10 min, 1 h, 6 h and 24 h after the first attempt', () => {
    expect(RETRY_SCHEDULE_MS).toHaveLength(5);
    expect([1, 2, 3, 4, 5].map((n) => mins(nextAttemptAt(first, n, 6)))).toEqual([
      2, 10, 60, 360, 1440,
    ]);
  });

  test('no retry after the sixth attempt, or when the template allows fewer', () => {
    expect(nextAttemptAt(first, 6, 6)).toBeNull();
    expect(nextAttemptAt(first, 2, 2)).toBeNull();
    expect(nextAttemptAt(first, 1, 1)).toBeNull();
  });
});

describe('gateway adapter helpers', () => {
  const a = new SmsAdapter('test');
  test('USSD responses use CON and END', () => {
    expect(a.ussdResponse('Hello')).toBe('CON Hello');
    expect(a.ussdResponse('Bye', { end: true })).toBe('END Bye');
  });
  test('voice XML escapes text', () => {
    const xml = a.voiceResponse([
      { say: 'A & B' },
      { getDigits: { prompt: { say: 'Press 1' }, callbackUrl: 'http://x/?a=1&b=2' } },
    ]);
    expect(xml).toContain('<Say voice="en-US-Standard-C">A &amp; B</Say>');
    expect(xml).toContain('callbackUrl="http://x/?a=1&amp;b=2"');
  });
  test('delivery reports map to delivered or failed', () => {
    expect(a.parseDeliveryReport({ id: '1', status: 'Success' }).status).toBe('delivered');
    expect(a.parseDeliveryReport({ id: '1', status: 'Failed', failureReason: 'Absent' })).toEqual({
      gatewayMessageId: '1',
      status: 'failed',
      reason: 'Absent',
    });
  });
});

describe('situation report text (US-C7)', () => {
  test('groups verified reports by payam and severity and never prints phone numbers', () => {
    const now = new Date('2026-12-13T10:00:00Z');
    const text = buildSitrep(
      [
        {
          id: 'GA-1',
          payam: 'Kongor',
          place: 'Kongor',
          severity: 'Severe',
          channel: 'web',
          hasAudio: true,
          status: 'Verified',
          createdAt: now,
        },
        {
          id: 'GA-2',
          payam: 'Kongor',
          place: 'Kongor',
          severity: 'High',
          channel: 'sms',
          status: 'Help sent',
          createdAt: now,
        },
        {
          id: 'GA-3',
          payam: 'Lith',
          place: 'Lith',
          severity: 'Low',
          channel: 'sms',
          status: 'Awaiting',
          createdAt: now,
        },
      ],
      { countyName: 'Twic East County', from: now, to: now, generatedAt: now, medianMinutes: 31 }
    );
    expect(text).toContain('- Kongor: 1 Severe, 1 High');
    expect(text).toContain('1 still awaiting verification');
    expect(text).toContain('Median time to verify: 31 minutes');
    expect(text).not.toMatch(/\+211/);
  });
});
