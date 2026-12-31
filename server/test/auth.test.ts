import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ACCESS_COOKIE, CSRF_COOKIE, REFRESH_COOKIE } from '../src/lib/auth.js';
import {
  agent,
  app,
  clearDatabase,
  connectTestDatabase,
  cookieValue,
  disconnectTestDatabase,
  getCsrf,
  registerUser,
  request,
} from './helpers.js';

const appInstance = app();

beforeAll(connectTestDatabase);
afterAll(disconnectTestDatabase);
beforeEach(clearDatabase);

describe('authentication', () => {
  it('registers a user and sets http-only auth cookies plus a readable CSRF cookie', async () => {
    const testAgent = agent(appInstance);
    const { response } = await registerUser(testAgent, {
      name: 'Aarav Mehta',
      email: 'aarav@example.com',
    });

    expect(response.body.user).toMatchObject({ name: 'Aarav Mehta', email: 'aarav@example.com' });
    expect(response.body.user).not.toHaveProperty('passwordHash');

    const cookies = response.headers['set-cookie'] as unknown as string[];
    expect(cookies.some((cookie) => cookie.startsWith(`${ACCESS_COOKIE}=`) && cookie.includes('HttpOnly'))).toBe(true);
    expect(cookies.some((cookie) => cookie.startsWith(`${REFRESH_COOKIE}=`) && cookie.includes('HttpOnly'))).toBe(true);

    const csrfResponse = await testAgent.get('/api/auth/csrf').expect(200);
    const csrfCookies = csrfResponse.headers['set-cookie'] as unknown as string[];
    expect(
      csrfCookies.some(
        (cookie) => cookie.startsWith(`${CSRF_COOKIE}=`) && !cookie.toLowerCase().includes('httponly'),
      ),
    ).toBe(true);
  });

  it('rejects mutations without a CSRF token', async () => {
    const testAgent = agent(appInstance);
    await testAgent
      .post('/api/auth/register')
      .send({ name: 'No CSRF', email: 'nocsrf@example.com', password: 'Password123!' })
      .expect(403);
  });

  it('rejects duplicate email registration', async () => {
    const firstAgent = agent(appInstance);
    await registerUser(firstAgent, { email: 'duplicate@example.com' });
    const secondAgent = agent(appInstance);
    const csrf = await getCsrf(secondAgent);
    const response = await secondAgent
      .post('/api/auth/register')
      .set('x-csrf-token', csrf)
      .send({ name: 'Another User', email: 'duplicate@example.com', password: 'Password123!' });
    expect(response.status).toBe(409);
  });

  it('logs in, reads /api/me, and rejects a wrong password', async () => {
    const ownerAgent = agent(appInstance);
    const { email, password } = await registerUser(ownerAgent, { email: 'login@example.com' });

    const loginAgent = agent(appInstance);
    const csrf = await getCsrf(loginAgent);
    await loginAgent
      .post('/api/auth/login')
      .set('x-csrf-token', csrf)
      .send({ email, password })
      .expect(200);

    const me = await loginAgent.get('/api/me').expect(200);
    expect(me.body.user.email).toBe(email);

    const badAgent = agent(appInstance);
    const badCsrf = await getCsrf(badAgent);
    await badAgent
      .post('/api/auth/login')
      .set('x-csrf-token', badCsrf)
      .send({ email, password: 'WrongPassword1!' })
      .expect(401);
  });

  it('rotates refresh tokens and detects refresh-token reuse', async () => {
    const testAgent = agent(appInstance);
    const { response } = await registerUser(testAgent);
    const oldRefresh = cookieValue(response, REFRESH_COOKIE);
    const csrf = await getCsrf(testAgent);

    await testAgent.post('/api/auth/refresh').set('x-csrf-token', csrf).expect(200);

    expect(oldRefresh).toBeTruthy();
    const csrfCookie = cookieValue(await testAgent.get('/api/auth/csrf'), CSRF_COOKIE) ?? csrf;

    const reuse = await request(appInstance)
      .post('/api/auth/refresh')
      .set('Cookie', `${REFRESH_COOKIE}=${oldRefresh}; ${CSRF_COOKIE}=${csrfCookie}`)
      .set('x-csrf-token', csrfCookie);

    expect(reuse.status).toBe(401);
  });

  it('revokes refresh tokens on logout and clears the CSRF cookie', async () => {
    const testAgent = agent(appInstance);
    await registerUser(testAgent);
    const csrf = await getCsrf(testAgent);
    const logoutResponse = await testAgent
      .post('/api/auth/logout')
      .set('x-csrf-token', csrf)
      .expect(204);

    const logoutCookies = (logoutResponse.headers['set-cookie'] ?? []) as unknown as string[];
    const clearedCsrf = logoutCookies.find((cookie) => cookie.startsWith(`${CSRF_COOKIE}=`));
    expect(clearedCsrf).toBeTruthy();
    expect(clearedCsrf).toMatch(new RegExp(`^${CSRF_COOKIE}=;|Expires=Thu, 01 Jan 1970`));

    const freshCsrf = await getCsrf(testAgent);
    await testAgent.post('/api/auth/refresh').set('x-csrf-token', freshCsrf).expect(401);
  });

  it('resets the password, revokes old sessions, and invalidates the reset token', async () => {
    const testAgent = agent(appInstance);
    const { email, password, response } = await registerUser(testAgent, {
      email: 'reset@example.com',
    });
    const oldRefresh = cookieValue(response, REFRESH_COOKIE);
    const csrf = await getCsrf(testAgent);

    const forgot = await testAgent
      .post('/api/auth/forgot-password')
      .set('x-csrf-token', csrf)
      .send({ email })
      .expect(200);
    const resetToken = forgot.body.resetToken as string;
    expect(resetToken).toBeTruthy();

    await testAgent
      .post('/api/auth/reset-password')
      .set('x-csrf-token', csrf)
      .send({ token: resetToken, password: 'BrandNew123!' })
      .expect(200);

    const oldLogin = agent(appInstance);
    const oldLoginCsrf = await getCsrf(oldLogin);
    await oldLogin
      .post('/api/auth/login')
      .set('x-csrf-token', oldLoginCsrf)
      .send({ email, password })
      .expect(401);

    const newLogin = agent(appInstance);
    const newLoginCsrf = await getCsrf(newLogin);
    await newLogin
      .post('/api/auth/login')
      .set('x-csrf-token', newLoginCsrf)
      .send({ email, password: 'BrandNew123!' })
      .expect(200);

    const csrfCookie = cookieValue(await testAgent.get('/api/auth/csrf'), CSRF_COOKIE) ?? csrf;
    const reuse = await request(appInstance)
      .post('/api/auth/refresh')
      .set('Cookie', `${REFRESH_COOKIE}=${oldRefresh}; ${CSRF_COOKIE}=${csrfCookie}`)
      .set('x-csrf-token', csrfCookie);
    expect(reuse.status).toBe(401);

    const resetRetryCsrf = await getCsrf(testAgent);
    const retryReset = await testAgent
      .post('/api/auth/reset-password')
      .set('x-csrf-token', resetRetryCsrf)
      .send({ token: resetToken, password: 'Another123!' });
    expect(retryReset.status).toBe(400);
  });
});
