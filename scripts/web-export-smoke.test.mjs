import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { smokeWebExport } from './web-export-smoke.mjs';

function fixture({ nested = false, title = 'SafeDose', cta = '/next' } = {}) {
  const dir = path.join(tmpdir(), `safedose-web-smoke-${process.pid}-${Math.random()}`);
  mkdirSync(path.join(dir, nested ? 'public' : ''), { recursive: true });
  writeFileSync(path.join(dir, 'sitemap.xml'), '<loc>https://example.test/public</loc>');
  const html = `<html><head><title>${title}</title><meta name="description" content="Description"><link href="https://example.test/public" rel="canonical"><meta content="SafeDose" property="og:title"></head><body><a data-testid="primary-cta" href="${cta}">Start</a></body></html>`;
  writeFileSync(path.join(dir, nested ? 'public/index.html' : 'public.html'), html);
  writeFileSync(path.join(dir, 'next.html'), '<html></html>');
  return dir;
}

test('accepts route.html and route/index.html export layouts', () => {
  assert.doesNotThrow(() => smokeWebExport(fixture()));
  assert.doesNotThrow(() => smokeWebExport(fixture({ nested: true })));
});

test('names the route when required metadata is empty', () => {
  assert.throws(() => smokeWebExport(fixture({ title: ' ' })), /route \/public: missing or empty title/);
});

test('rejects a primary CTA whose internal target was not exported', () => {
  assert.throws(() => smokeWebExport(fixture({ cta: '/missing' })), /route \/public: primary CTA href \/missing does not resolve/);
});
