#!/usr/bin/env node

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const ALLOWED_EXTERNAL_PROTOCOLS = new Set(['https:', 'mailto:']);

function fail(route, message) {
  throw new Error(`Web export smoke failed for route ${route}: ${message}`);
}

function attributes(tag) {
  return new Map(
    [...tag.matchAll(/\s([\w:-]+)=(?:"([^"]*)"|'([^']*)')/g)]
      .map(([, name, doubleQuoted, singleQuoted]) => [name.toLowerCase(), doubleQuoted ?? singleQuoted]),
  );
}

function routeFiles(route) {
  if (route === '/') return ['index.html'];
  const stem = route.replace(/^\/+|\/+$/g, '');
  return [`${stem}.html`, `${stem}/index.html`];
}

function findRouteFile(distDir, route) {
  return routeFiles(route).find((file) => existsSync(path.join(distDir, file)));
}

function findMeta(head, attribute, value) {
  return [...head.matchAll(/<meta\b[^>]*>/gi)]
    .map(([tag]) => attributes(tag))
    .find((attrs) => attrs.get(attribute) === value);
}

function findCanonical(head) {
  return [...head.matchAll(/<link\b[^>]*>/gi)]
    .map(([tag]) => attributes(tag))
    .find((attrs) => attrs.get('rel')?.split(/\s+/).includes('canonical'));
}

function routeExists(distDir, pathname) {
  if (pathname === '/') return existsSync(path.join(distDir, 'index.html'));
  return Boolean(findRouteFile(distDir, pathname));
}

function validatePrimaryCta(distDir, route, body, siteOrigin) {
  const anchors = [...body.matchAll(/<a\b[^>]*>/gi)].map(([tag]) => attributes(tag));
  const primary = anchors.find((attrs) => /primary[-_ ]?cta/i.test(
    `${attrs.get('data-testid') ?? ''} ${attrs.get('id') ?? ''} ${attrs.get('class') ?? ''}`,
  )) ?? anchors[0];

  // Static splash pages may redirect during hydration and have no rendered CTA.
  if (!primary) return;
  const href = primary.get('href')?.trim();
  if (!href) fail(route, 'primary CTA is missing an href');

  let target;
  try {
    target = new URL(href, siteOrigin);
  } catch {
    fail(route, `primary CTA has an invalid href: ${href}`);
  }
  if (target.origin === siteOrigin) {
    if (!routeExists(distDir, target.pathname)) {
      fail(route, `primary CTA href ${href} does not resolve to an exported route`);
    }
    return;
  }
  if (!ALLOWED_EXTERNAL_PROTOCOLS.has(target.protocol)) {
    fail(route, `primary CTA href ${href} uses a disallowed external protocol`);
  }
}

export function smokeWebExport(distDir) {
  const sitemapFile = path.join(distDir, 'sitemap.xml');
  if (!existsSync(sitemapFile)) throw new Error(`Web export smoke failed: missing ${sitemapFile}`);
  const sitemap = readFileSync(sitemapFile, 'utf8');
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, value]) => new URL(value));
  if (urls.length === 0) throw new Error('Web export smoke failed: sitemap has no public routes');

  for (const url of urls) {
    const route = url.pathname;
    const file = findRouteFile(distDir, route);
    if (!file) fail(route, `missing export, expected ${routeFiles(route).join(' or ')}`);
    const html = readFileSync(path.join(distDir, file), 'utf8');
    const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1];
    if (!head) fail(route, `${file} is missing a head`);
    const body = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? '';
    const title = head.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1].trim();
    if (!title) fail(route, 'missing or empty title');

    const description = findMeta(head, 'name', 'description')?.get('content')?.trim();
    if (!description) fail(route, 'missing or empty meta description');
    const canonical = findCanonical(head)?.get('href')?.trim();
    if (!canonical) fail(route, 'missing canonical link');
    const ogTitle = findMeta(head, 'property', 'og:title')?.get('content')?.trim();
    if (!ogTitle) fail(route, 'missing or empty og:title');

    validatePrimaryCta(distDir, route, body, url.origin);
    console.log(`Web export smoke passed for route ${route} (${file})`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const distDir = path.resolve(process.argv[2] ?? fileURLToPath(new URL('../dist/', import.meta.url)));
  try {
    smokeWebExport(distDir);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
