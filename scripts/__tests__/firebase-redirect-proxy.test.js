/* eslint-env jest */
const { routes } = require('../../vercel.json');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

describe('Firebase redirect proxy routes', () => {
  const auth = routes.findIndex((route) => route.src === '/__/auth/(.*)');
  const firebase = routes.findIndex((route) => route.src === '/__/firebase/(.*)');
  const catchAll = routes.findIndex((route) => route.dest === '/index.html');
  const indexFor = (path) => routes.findIndex((route) => route.src && new RegExp(`^${route.src}$`).test(path));

  it('proxies both helper namespaces before generic security headers and the SPA catch-all', () => {
    expect(auth).toBe(0);
    expect(firebase).toBe(1);
    expect(catchAll).toBeGreaterThan(firebase);
    expect(indexFor('/__/auth/handler')).toBe(auth);
    expect(indexFor('/__/firebase/init.json')).toBe(firebase);
    expect(routes[auth].dest).toBe('https://safedose-e320d.firebaseapp.com/__/auth/$1');
    expect(routes[firebase].dest).toBe('https://safedose-e320d.firebaseapp.com/__/firebase/$1');
    expect(routes[auth].dest).not.toMatch(/^https?:\/\/safedose\.rodneygainous\.com/);
  });

  it('allows same-origin framing only on the proxied helper paths', () => {
    for (const index of [auth, firebase]) {
      expect(routes[index].headers['Content-Security-Policy']).toContain("frame-ancestors 'self'");
      expect(routes[index].headers['X-Frame-Options']).toBe('SAMEORIGIN');
    }
    const siteRoute = routes.find((route) => route.src === '/(.*)' && route.continue);
    const siteHeaders = siteRoute.headers;
    expect(siteRoute).toBeDefined();
    expect(siteHeaders['Strict-Transport-Security']).toBe('max-age=31536000');
    expect(siteHeaders['X-Content-Type-Options']).toBe('nosniff');
    expect(siteHeaders['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(siteHeaders['X-Frame-Options']).toBe('DENY');
    expect(siteHeaders['Content-Security-Policy']).toContain("frame-ancestors 'none'");
  });

  it('keeps FIREBASE_AUTH_DOMAIN configurable with the existing Firebase default', () => {
    const config = readFileSync(join(__dirname, '../../app.config.js'), 'utf8');
    expect(config).toContain('process.env.FIREBASE_AUTH_DOMAIN || "safedose-e320d.firebaseapp.com"');
  });
});
