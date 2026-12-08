/* eslint-env jest */
// Remaining failure paths for the three billing endpoints that the older suites
// (billing-endpoints, billing-failure-paths, create-portal-session, stripe-webhook)
// do not reach. Everything external is mocked or signed locally: no live Stripe
// calls, no real Firebase, and only fake fixture secrets.
//
// Current webhook behavior: api/stripe-webhook.js has no subscription-update TODOs
// and writes nothing itself. It verifies the signature and mode, then hands every
// event to fulfillStripeEvent. These tests pin that, they do not add persistence.

const { Buffer } = require('node:buffer');
const { Readable } = require('node:stream');

const mockCreatePortal = jest.fn();
const mockVerifyIdToken = jest.fn();
const mockGet = jest.fn();
const mockStripeConfig = { secretKey: 'sk_test_fixture', mode: 'test' };

// Keep the real Stripe webhook signer and verifier, but never build an API client
// that could reach the network.
jest.mock('stripe', () => Object.assign(
  jest.fn(() => ({ billingPortal: { sessions: { create: mockCreatePortal } } })),
  { webhooks: jest.requireActual('stripe').webhooks },
));
jest.mock('../../lib/stripeConfig.server', () => mockStripeConfig);
jest.mock('../../lib/stripeFulfillment.server', () => ({ fulfillStripeEvent: jest.fn() }));
jest.mock('../../lib/firebaseAdmin.server', () => ({
  getBillingFirebase: jest.fn(() => ({
    auth: { verifyIdToken: mockVerifyIdToken },
    db: { collection: () => ({ doc: () => ({ collection: () => ({ doc: () => ({ get: mockGet }) }) }) }) },
  })),
}));

const Stripe = require('stripe');
const { getBillingFirebase } = require('../../lib/firebaseAdmin.server');
const { fulfillStripeEvent } = require('../../lib/stripeFulfillment.server');
const portal = require('../create-portal-session');
const status = require('../get-subscription-status');
const webhook = require('../stripe-webhook');

const signingSecret = 'whsec_edge_fixture';
let res;
let requestId = 0;

beforeEach(() => {
  jest.clearAllMocks();
  mockStripeConfig.secretKey = 'sk_test_fixture';
  mockStripeConfig.mode = 'test';
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.replaceProperty(process, 'env', { ...process.env, STRIPE_WEBHOOK_SECRET: signingSecret });
  mockVerifyIdToken.mockResolvedValue({ uid: 'user-1', firebase: { sign_in_provider: 'google.com' } });
  mockGet.mockResolvedValue({ data: () => ({ customerId: 'cus_fixture', plan: 'photo_check' }) });
  mockCreatePortal.mockResolvedValue({ id: 'bps_fixture', url: 'https://billing.stripe.com/fixture' });
  res = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis(), setHeader: jest.fn() };
});
afterEach(() => jest.restoreAllMocks());

// Each request gets its own address so the module-level rate limiters never
// turn a failure-path assertion into an unrelated 429.
const post = (extra = {}) => ({
  method: 'POST',
  headers: {},
  socket: { remoteAddress: `203.0.113.${++requestId}` },
  ...extra,
});

describe('create-portal-session', () => {
  it.each([
    ['embedded credentials', 'https://user:pass@safe-dose.vercel.app/settings'],
    ['an explicit port', 'https://safe-dose.vercel.app:8443/settings'],
    ['plain http on the production host', 'http://safe-dose.vercel.app/settings'],
    ['a preview-like host outside the project', 'https://safe-dose-abc-someone-else.vercel.app/settings'],
    ['a trailing-slash path', 'https://safe-dose.vercel.app/settings/'],
    ['a value that is not a URL', 'not a url'],
  ])('rejects a return URL with %s before authenticating or calling Stripe', async (_label, returnUrl) => {
    await portal(post({ body: { idToken: 'fixture-token', returnUrl } }), res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: 'Invalid return URL.' });
    expect(mockVerifyIdToken).not.toHaveBeenCalled();
    expect(mockCreatePortal).not.toHaveBeenCalled();
  });

  it('rejects localhost even outside production because the portal never allows local return URLs', async () => {
    jest.replaceProperty(process, 'env', { ...process.env, VERCEL_ENV: 'development' });
    await portal(post({ body: { idToken: 'fixture-token', returnUrl: 'http://localhost:8081/settings' } }), res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(mockCreatePortal).not.toHaveBeenCalled();
  });

  it.each([
    'https://safedose.rodneygainous.com/settings',
    'https://safe-dose-git-feature-rodneygs-projects.vercel.app/settings',
  ])('accepts the allowed host %s and passes it to Stripe unchanged', async returnUrl => {
    await portal(post({ body: { idToken: 'fixture-token', returnUrl } }), res);
    expect(mockCreatePortal).toHaveBeenCalledWith({ customer: 'cus_fixture', return_url: returnUrl });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ url: 'https://billing.stripe.com/fixture', sessionId: 'bps_fixture' });
  });

  it('returns 401 when the request has no body at all', async () => {
    await portal(post(), res);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(mockVerifyIdToken).not.toHaveBeenCalled();
    expect(mockCreatePortal).not.toHaveBeenCalled();
  });

  it.each(['a string', 'idToken=abc', 42])('rejects a non-object body %p with 400', async body => {
    await portal(post({ body }), res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: 'Invalid request' });
    expect(mockVerifyIdToken).not.toHaveBeenCalled();
  });

  it('returns a sanitized 503 when reading the billing account fails, without calling Stripe', async () => {
    mockGet.mockRejectedValueOnce(new Error('firestore quota detail'));
    await portal(post({ body: { idToken: 'fixture-token' } }), res);
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith({ error: 'Payments are temporarily unavailable.' });
    expect(JSON.stringify(res.json.mock.calls)).not.toContain('firestore');
    expect(mockCreatePortal).not.toHaveBeenCalled();
  });

  it('does not leak the Stripe message for an invalid request error', async () => {
    mockCreatePortal.mockRejectedValueOnce(Object.assign(
      new Error('No such customer: cus_fixture'),
      { type: 'StripeInvalidRequestError' },
    ));
    await portal(post({ body: { idToken: 'fixture-token' } }), res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: 'Invalid request to Stripe' });
    expect(JSON.stringify(res.json.mock.calls)).not.toContain('cus_fixture');
  });

  it('returns a sanitized 503 when Stripe resolves without a portal session', async () => {
    mockCreatePortal.mockResolvedValueOnce(undefined);
    await portal(post({ body: { idToken: 'fixture-token' } }), res);
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith({ error: 'Payments are temporarily unavailable.' });
  });
});

describe('get-subscription-status', () => {
  it('returns a sanitized 503 when account data cannot be decoded', async () => {
    mockGet.mockResolvedValueOnce({ data: () => { throw new Error('decode detail'); } });
    await status(post({ body: { idToken: 'fixture-token' } }), res);
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith({ error: 'Payments are temporarily unavailable.' });
    expect(JSON.stringify(res.json.mock.calls)).not.toContain('decode detail');
  });

  it('never builds a Stripe client, even when the Stripe key is unusable', async () => {
    mockStripeConfig.secretKey = undefined;
    await status(post({ body: { idToken: 'fixture-token' } }), res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(Stripe).not.toHaveBeenCalled();
  });

  it('returns 401 for an empty Bearer header instead of falling back to the body token', async () => {
    await status(post({ headers: { authorization: 'Bearer ' }, body: { idToken: 'fixture-token' } }), res);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(mockVerifyIdToken).not.toHaveBeenCalled();
  });
});

describe('stripe-webhook with real local signing', () => {
  const baseEvent = {
    id: 'evt_edge_fixture',
    object: 'event',
    livemode: false,
    type: 'customer.subscription.updated',
    data: { object: { id: 'sub_fixture', status: 'past_due' } },
  };
  const sign = (payload, extra = {}) =>
    Stripe.webhooks.generateTestHeaderString({ payload, secret: signingSecret, ...extra });
  const request = (payload, signature) => Object.assign(Readable.from([Buffer.from(payload)]), {
    method: 'POST',
    headers: signature === undefined ? {} : { 'stripe-signature': signature },
  });

  it('rejects a replayed signature older than the Stripe tolerance', async () => {
    const payload = JSON.stringify(baseEvent);
    const timestamp = Math.floor(Date.now() / 1000) - 60 * 60;
    await webhook(request(payload, sign(payload, { timestamp })), res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: 'Invalid Stripe signature.' });
    expect(fulfillStripeEvent).not.toHaveBeenCalled();
    expect(getBillingFirebase).not.toHaveBeenCalled();
  });

  it.each([
    ['an empty string', ''],
    ['a header with no v1 signature', `t=${Math.floor(Date.now() / 1000)}`],
  ])('rejects a signature header that is %s', async (_label, signature) => {
    const payload = JSON.stringify(baseEvent);
    await webhook(request(payload, signature), res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: 'Invalid Stripe signature.' });
    expect(fulfillStripeEvent).not.toHaveBeenCalled();
  });

  it('rejects a correctly signed event that has no livemode flag', async () => {
    const { livemode: _omit, ...withoutMode } = baseEvent;
    const payload = JSON.stringify(withoutMode);
    await webhook(request(payload, sign(payload)), res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: 'Webhook mode mismatch.' });
    expect(fulfillStripeEvent).not.toHaveBeenCalled();
    expect(getBillingFirebase).not.toHaveBeenCalled();
  });

  it('hands a correctly signed subscription update to fulfillment as parsed, with no own writes', async () => {
    const payload = JSON.stringify(baseEvent);
    await webhook(request(payload, sign(payload)), res);
    expect(fulfillStripeEvent).toHaveBeenCalledTimes(1);
    const [, db, mode, event] = fulfillStripeEvent.mock.calls[0];
    expect(mode).toBe('test');
    expect(event).toEqual(baseEvent);
    expect(db).toBe(getBillingFirebase.mock.results[0].value.db);
    expect(mockGet).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ received: true });
  });

  it('returns 400 for a correctly signed test event while running in live mode, before building a client', async () => {
    // Live mode needs a live-mode key, so mode mismatch is checked before any client is built.
    mockStripeConfig.mode = 'live';
    mockStripeConfig.secretKey = 'sk_live_fixture';
    const payload = JSON.stringify(baseEvent);
    await webhook(request(payload, sign(payload)), res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: 'Webhook mode mismatch.' });
    expect(Stripe).not.toHaveBeenCalled();
  });
});
