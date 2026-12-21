const {
  ALPHABET,
  generateCode,
  normaliseCode,
  validateCode,
  formatCode,
  createUniqueCode,
} = require('../../src/lib/verificationCode');

describe('verification code generator (TC14, TC15)', () => {
  test('alphabet has 31 characters and leaves out 0, 1, I, L and O', () => {
    expect(ALPHABET).toHaveLength(31);
    expect(new Set(ALPHABET).size).toBe(31);
    for (const c of '01ILO') expect(ALPHABET).not.toContain(c);
  });

  test('100,000 codes are 8 characters from the alphabet and all unique', () => {
    const seen = new Set();
    for (let i = 0; i < 100000; i += 1) {
      const code = generateCode();
      expect(code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/);
      seen.add(code);
    }
    expect(seen.size).toBe(100000);
  });

  test('every character is used (no modulo bias towards the start)', () => {
    const counts = {};
    for (let i = 0; i < 20000; i += 1)
      for (const c of generateCode()) counts[c] = (counts[c] || 0) + 1;
    expect(Object.keys(counts)).toHaveLength(31);
    const values = Object.values(counts);
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    for (const v of values) expect(Math.abs(v - mean) / mean).toBeLessThan(0.1);
  });

  test('rejects random bytes 248 to 255 instead of wrapping them', () => {
    let call = 0;
    const fake = (n) => {
      call += 1;
      return Buffer.alloc(n, call === 1 ? 250 : 0); // first buffer all rejected, then all "A"
    };
    expect(generateCode(fake)).toBe('AAAAAAAA');
  });

  test('normalises case, spaces and the hyphen', () => {
    expect(normaliseCode('hs3y-zb3v')).toBe('HS3YZB3V');
    expect(normaliseCode(' HS3Y ZB3V ')).toBe('HS3YZB3V');
    expect(formatCode('hs3yzb3v')).toBe('HS3Y-ZB3V');
  });

  test('validation explains forbidden characters', () => {
    expect(validateCode('HS3YZB3V')).toEqual({ ok: true });
    expect(validateCode('HS3YZB30').reason).toBe('forbidden_characters');
    expect(validateCode('HSIYZB3V').reason).toBe('forbidden_characters');
    expect(validateCode('HS3Y').reason).toBe('length');
  });

  test('draws again when the unique index rejects a code', async () => {
    const codes = ['AAAAAAAA', 'BBBBBBBB'];
    const taken = new Set(['AAAAAAAA']);
    const stored = await createUniqueCode(
      async (code) => {
        if (taken.has(code)) {
          const err = new Error('duplicate key');
          err.code = '23505';
          err.constraint = 'receipts_verification_code_key';
          throw err;
        }
        return code;
      },
      { generate: () => codes.shift() }
    );
    expect(stored).toBe('BBBBBBBB');
  });

  test('other database errors are not swallowed', async () => {
    await expect(
      createUniqueCode(async () => {
        throw Object.assign(new Error('boom'), { code: '08006' });
      })
    ).rejects.toThrow('boom');
  });
});
