// Runs before every test file. Values here win over .env because dotenv never overrides.
process.env.NODE_ENV = 'test';
process.env.WEBHOOK_SECRET = 'test-webhook-secret';
process.env.JWT_SECRET = 'test-jwt-secret';
process.env.AUTH_RATE_LIMIT_MAX = '1000';
process.env.CODE_LOOKUP_LIMIT_PER_MIN = '10';
process.env.SMS_PROVIDER = 'console';
process.env.DEMO_ACCOUNTS = 'true';
process.env.UPLOAD_DIR = 'server/uploads/test';
