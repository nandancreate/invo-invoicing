process.env.NODE_ENV = 'test';
process.env.MONGO_URI = 'mongodb://127.0.0.1:27017/ledgerly-test-placeholder';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-that-is-long-enough-0000000000';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-that-is-long-enough-111111111';
process.env.CLIENT_ORIGIN = 'http://localhost:3000';
process.env.RESET_TOKEN_IN_RESPONSE = 'true';
process.env.COOKIE_DOMAIN = '';
