const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..', '..');
require('dotenv').config({ path: path.join(ROOT_DIR, '.env'), quiet: true });

const env = process.env;
const isTest = env.NODE_ENV === 'test';

function int(name, fallback) {
  const v = parseInt(env[name], 10);
  return Number.isFinite(v) ? v : fallback;
}

const config = {
  rootDir: ROOT_DIR,
  env: env.NODE_ENV || 'development',
  isTest,
  isProduction: env.NODE_ENV === 'production',
  port: int('PORT', 4000),
  publicBaseUrl: (env.PUBLIC_BASE_URL || 'http://localhost:4000').replace(/\/$/, ''),
  corsOrigin: env.CORS_ORIGIN || '',
  timezone: env.APP_TIMEZONE || 'Africa/Juba',
  databaseUrl: isTest
    ? env.DATABASE_URL_TEST
    : env.DATABASE_URL || 'postgres://gelabor:gelabor@localhost:5432/gelabor',
  jwtSecret: env.JWT_SECRET || 'dev-only-jwt-secret',
  jwtExpiresIn: env.JWT_EXPIRES_IN || '30m',
  phoneEncryptionKey:
    env.PHONE_ENCRYPTION_KEY || '0000000000000000000000000000000000000000000000000000000000000000',
  phoneHashKey: env.PHONE_HASH_KEY || 'dev-only-phone-hash-key',
  webhookSecret: env.WEBHOOK_SECRET || '',
  authRateLimitMax: int('AUTH_RATE_LIMIT_MAX', 30),
  codeLookupLimitPerMin: int('CODE_LOOKUP_LIMIT_PER_MIN', 10),
  demoAccounts: (env.DEMO_ACCOUNTS || 'true') === 'true',
  // Google OAuth client ID (FR25). Must match the client's VITE_GOOGLE_CLIENT_ID.
  // Create one at https://console.cloud.google.com/apis/credentials ("Web application").
  googleClientId: env.GOOGLE_CLIENT_ID || '',
  sms: {
    provider: env.SMS_PROVIDER || 'console',
    atUsername: env.AT_USERNAME || 'sandbox',
    atApiKey: env.AT_API_KEY || '',
    atSenderId: env.AT_SENDER_ID || '',
    shortcode: env.SMS_SHORTCODE || '8080',
    helpline: env.HELPLINE_NUMBER || '+211 920 000 999',
    voiceNumber: env.VOICE_NUMBER || '+211 920 000 888',
    defaultCounty: env.DEFAULT_COUNTY || 'Twic East',
    workerInline: (env.SMS_WORKER_INLINE || 'true') === 'true' && !isTest,
    workerIntervalMs: int('SMS_WORKER_INTERVAL_MS', 15000),
    deliveryTimeoutMin: int('SMS_DELIVERY_TIMEOUT_MIN', 0),
  },
  voice: {
    promptBaseUrl: (env.VOICE_PROMPT_BASE_URL || '').replace(/\/$/, ''),
    maxSeconds: int('VOICE_MAX_SECONDS', 120),
  },
  uploadDir: path.resolve(ROOT_DIR, env.UPLOAD_DIR || 'server/uploads'),
  maxAudioMb: int('MAX_AUDIO_MB', 10),
};

if (config.isProduction) {
  for (const [key, bad] of [
    ['JWT_SECRET', 'change-me-to-a-long-random-string'],
    ['WEBHOOK_SECRET', 'change-me-webhook-secret'],
  ]) {
    if (!env[key] || env[key] === bad) {
      throw new Error(`${key} must be set to a real secret in production`);
    }
  }
}

module.exports = config;
