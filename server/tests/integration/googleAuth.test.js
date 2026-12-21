// Must be set before src/config.js is first required (by src/app.js below): dotenv never
// overrides a value already present in process.env.
process.env.GOOGLE_CLIENT_ID = 'test-google-client-id';

const mockVerifyIdToken = jest.fn();
jest.mock('google-auth-library', () => ({
  OAuth2Client: jest.fn().mockImplementation(() => ({ verifyIdToken: mockVerifyIdToken })),
}));

const request = require('supertest');
const { createApp } = require('../../src/app');
const { closePool } = require('../../src/db/pool');
const { describeDb } = require('../helpers');

const verifyIdToken = mockVerifyIdToken;

function googlePayload(over = {}) {
  return {
    getPayload: () => ({
      sub: 'google-sub-1',
      email: 'reporter@example.com',
      email_verified: true,
      name: 'A Reporter',
      ...over,
    }),
  };
}

describeDb('google sign-in (integration)', () => {
  const app = createApp();
  afterAll(closePool);
  afterEach(() => verifyIdToken.mockReset());

  test('rejects a token that does not verify', async () => {
    verifyIdToken.mockRejectedValueOnce(new Error('bad token'));
    const res = await request(app).post('/api/auth/google').send({ idToken: 'bad-token-value' });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('invalid_google_token');
  });

  test('rejects a verified token whose email is not verified', async () => {
    verifyIdToken.mockResolvedValueOnce(googlePayload({ email_verified: false }));
    const res = await request(app).post('/api/auth/google').send({ idToken: 'ok-token-long-enough' });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('invalid_google_token');
  });

  test('a new Google identity gets a short-lived signup token, not an account', async () => {
    verifyIdToken.mockResolvedValueOnce(
      googlePayload({ sub: 'google-sub-new-1', email: 'new.reporter@example.com', name: 'New Reporter' })
    );
    const res = await request(app).post('/api/auth/google').send({ idToken: 'good-token' });
    expect(res.status).toBe(200);
    expect(res.body.needsRegistration).toBe(true);
    expect(res.body.signup).toMatchObject({ email: 'new.reporter@example.com', name: 'New Reporter' });
    expect(typeof res.body.signup.token).toBe('string');
  });

  test('registering with that signup token links the Google account and needs no password', async () => {
    verifyIdToken.mockResolvedValueOnce(
      googlePayload({ sub: 'google-sub-new-2', email: 'linked.reporter@example.com', name: 'Linked Reporter' })
    );
    const google = await request(app).post('/api/auth/google').send({ idToken: 'good-token' });
    const signupToken = google.body.signup.token;

    const phone = '+211927000111';
    const res = await request(app).post('/api/auth/register').send({
      name: 'Linked Reporter',
      phone,
      countyId: 1,
      acceptTerms: true,
      googleSignupToken: signupToken,
    });
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ phone, email: 'linked.reporter@example.com', hasGoogle: true });

    // Signing in with the same Google account now returns that account directly.
    verifyIdToken.mockResolvedValueOnce(
      googlePayload({ sub: 'google-sub-new-2', email: 'linked.reporter@example.com', name: 'Linked Reporter' })
    );
    const again = await request(app).post('/api/auth/google').send({ idToken: 'good-token-2' });
    expect(again.status).toBe(200);
    expect(again.body.user).toMatchObject({ phone, email: 'linked.reporter@example.com' });
  });

  test('registering without a password or a Google token is rejected', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'No Auth', phone: '+211927000112', countyId: 1, acceptTerms: true });
    expect(res.status).toBe(422);
  });

  test('an expired or forged signup token is rejected', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Bad Token',
      phone: '+211927000113',
      countyId: 1,
      acceptTerms: true,
      googleSignupToken: 'not-a-real-token',
    });
    expect(res.status).toBe(422);
    expect(res.body.error).toBe('google_token_expired');
  });
});
