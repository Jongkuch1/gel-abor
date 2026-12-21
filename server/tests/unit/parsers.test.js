const { parseInboundText, parseReference } = require('../../src/lib/smsParser');
const { parseSeverity, matchPayam } = require('../../src/lib/severity');
const { ussdStep } = require('../../src/lib/ussdMenu');

const PAYAMS = ['Ajuong', 'Kongor', 'Lith', 'Nyuak', 'Pakeer'];

describe('inbound SMS parser (TC05 to TC07)', () => {
  test('FLOOD KONGOR 3 water near homes by the school', () => {
    expect(parseInboundText('FLOOD KONGOR 3 water near homes by the school')).toEqual({
      type: 'report',
      placeTokens: ['KONGOR'],
      severity: 'High',
      description: 'water near homes by the school',
    });
  });

  test('lower case, payam prefix and severity word', () => {
    const p = parseInboundText('flood kon high water near homes');
    expect(p.severity).toBe('High');
    expect(matchPayam(p.placeTokens[0], PAYAMS)).toBe('Kongor');
  });

  test('REPORT is accepted as a synonym for FLOOD', () => {
    expect(parseInboundText('REPORT Pakeer severe homes flooded')).toMatchObject({
      type: 'report',
      severity: 'Severe',
    });
  });

  test('two-word places', () => {
    expect(parseInboundText('FLOOD Old Fangak 4 river over the bank')).toMatchObject({
      placeTokens: ['Old', 'Fangak'],
      severity: 'Severe',
    });
  });

  test('missing severity keeps the text', () => {
    expect(parseInboundText('FLOOD Lith water everywhere')).toMatchObject({
      severity: null,
      description: 'water everywhere',
    });
  });

  test('STATUS with a report number or a code', () => {
    expect(parseInboundText('STATUS GA-1043')).toEqual({ type: 'status', reportId: 'GA-1043' });
    expect(parseInboundText('status 1043')).toEqual({ type: 'status', reportId: 'GA-1043' });
    expect(parseInboundText('Status hs3y-zb3v')).toEqual({ type: 'status', code: 'HS3YZB3V' });
    expect(parseReference('nonsense')).toBeNull();
  });

  test('a message without a keyword is unreadable', () => {
    expect(parseInboundText('water is coming')).toEqual({ type: 'unknown' });
    expect(parseInboundText('')).toEqual({ type: 'unknown' });
  });

  test('severity parsing', () => {
    expect(parseSeverity('1')).toBe('Low');
    expect(parseSeverity('MODERATE')).toBe('Moderate');
    expect(parseSeverity('sev')).toBe('Severe');
    expect(parseSeverity('5')).toBeNull();
    expect(parseSeverity('water')).toBeNull();
  });
});

describe('USSD menu (Appendix H)', () => {
  const run = (text) =>
    ussdStep({ text, payams: PAYAMS, voiceNumber: '+211 1', helpline: '+211 2' });

  test('opening screen', () => {
    const s = run('');
    expect(s.end).toBe(false);
    expect(s.message).toMatch(/1 Report a flood\n2 Check a report\n3 Help/);
  });

  test('full report path (TC09)', () => {
    expect(run('1').message).toContain('5 Pakeer\n6 Not sure');
    expect(run('1*5').message).toContain('How serious?');
    expect(run('1*5*2').message).toContain('Type the place');
    expect(run('1*5*2*near the school').message).toBe(
      'Send report?\nPakeer, Moderate, near the school\n1 Send\n2 Cancel'
    );
    expect(run('1*5*2*near the school*1')).toEqual({
      end: true,
      message: null,
      action: { type: 'create', payam: 'Pakeer', severity: 'Moderate', place: 'near the school' },
    });
  });

  test('0 skips the place; 6 means not sure', () => {
    expect(run('1*6*4*0*1').action).toEqual({
      type: 'create',
      payam: 'not given',
      severity: 'Severe',
      place: null,
    });
  });

  test('cancel saves nothing (TC10)', () => {
    expect(run('1*2*3*0*2')).toEqual({ end: true, message: 'Report cancelled. Nothing was sent.' });
  });

  test('invalid choice repeats the screen once, then ends with help', () => {
    expect(run('1*9').message).toMatch(/^Choose a number from the list\.\nWhere is the flooding\?/);
    expect(run('1*9*9')).toEqual({ end: true, message: expect.stringContaining('call +211 2') });
    expect(run('1*9*2').message).toContain('How serious?');
  });

  test('check a report and help', () => {
    expect(run('2').message).toBe('Type your report number or code');
    expect(run('2*GA-1043').action).toEqual({ type: 'status', ref: 'GA-1043' });
    expect(run('3').end).toBe(true);
  });
});
