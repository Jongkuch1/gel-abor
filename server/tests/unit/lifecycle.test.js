const { checkTransition, allowedNext, TEMPLATE_FOR_STATUS } = require('../../src/lib/lifecycle');

const county = { id: 'officer-1', role: 'county_authority', county_id: 1 };
const state = { id: 'state-1', role: 'state_admin', county_id: null };
const report = (over = {}) => ({
  status: 'Awaiting',
  county_id: 1,
  reporter_id: 'reporter-1',
  county_status: 'live',
  ...over,
});
const code = (fn) => {
  try {
    fn();
  } catch (e) {
    return e.code;
  }
  return 'ok';
};

describe('report lifecycle rules (Table 3.12)', () => {
  test('main path and the shortcut from Verified to Resolved', () => {
    expect(allowedNext('Awaiting')).toEqual(['Verified', 'Rejected']);
    expect(allowedNext('Verified')).toEqual(['Help sent', 'Resolved']);
    expect(allowedNext('Help sent')).toEqual(['Resolved']);
    expect(allowedNext('Resolved')).toEqual([]);
    expect(allowedNext('Rejected')).toEqual([]);
  });

  test('county authority can verify an Awaiting report in its county (TC19)', () => {
    expect(checkTransition(report(), county, { to: 'Verified' })).toEqual({ fallback: false });
  });

  test('invalid transitions are refused (TC21)', () => {
    expect(code(() => checkTransition(report(), county, { to: 'Help sent' }))).toBe(
      'invalid_transition'
    );
    expect(
      code(() => checkTransition(report({ status: 'Rejected' }), county, { to: 'Verified' }))
    ).toBe('final_status');
    expect(
      code(() => checkTransition(report({ status: 'Resolved' }), county, { to: 'Help sent' }))
    ).toBe('final_status');
  });

  test('rejection needs a reason (TC20)', () => {
    expect(code(() => checkTransition(report(), county, { to: 'Rejected' }))).toBe(
      'reason_required'
    );
    expect(checkTransition(report(), county, { to: 'Rejected', reason: 'duplicate' })).toEqual({
      fallback: false,
    });
  });

  test('Verified to Resolved needs a note, Help sent to Resolved does not', () => {
    expect(
      code(() => checkTransition(report({ status: 'Verified' }), county, { to: 'Resolved' }))
    ).toBe('note_required');
    expect(
      checkTransition(report({ status: 'Verified' }), county, {
        to: 'Resolved',
        note: 'Water went down',
      }).fallback
    ).toBe(false);
    expect(
      checkTransition(report({ status: 'Help sent' }), county, { to: 'Resolved' }).fallback
    ).toBe(false);
  });

  test('separation of duty: an officer cannot act on their own report (TC22)', () => {
    expect(
      code(() => checkTransition(report({ reporter_id: 'officer-1' }), county, { to: 'Verified' }))
    ).toBe('separation_of_duty');
  });

  test('another county is "not found" for a county authority', () => {
    expect(code(() => checkTransition(report({ county_id: 2 }), county, { to: 'Verified' }))).toBe(
      'not_found'
    );
  });

  test('state may act only for counties without an active county authority (TC24)', () => {
    expect(code(() => checkTransition(report(), state, { to: 'Verified' }))).toBe(
      'county_has_authority'
    );
    expect(checkTransition(report({ county_status: 'test' }), state, { to: 'Verified' })).toEqual({
      fallback: true,
    });
  });

  test('reporters cannot change status', () => {
    expect(
      code(() => checkTransition(report(), { id: 'x', role: 'reporter' }, { to: 'Verified' }))
    ).toBe('forbidden');
  });

  test('a stale status is refused so two officers cannot both act', () => {
    expect(
      code(() =>
        checkTransition(report({ status: 'Verified' }), county, {
          to: 'Help sent',
          expectedFrom: 'Awaiting',
        })
      )
    ).toBe('stale_status');
  });

  test('each status maps to its SMS template', () => {
    expect(TEMPLATE_FOR_STATUS).toEqual({
      Awaiting: 'T1',
      Verified: 'T2',
      Rejected: 'T3',
      'Help sent': 'T4',
      Resolved: 'T5',
    });
  });
});
