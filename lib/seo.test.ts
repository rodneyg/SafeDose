import fs from 'fs';
import path from 'path';
import { canonicalUrl, getSeoMetadata, SITE_URL } from './seo';

const publicDir = path.join(__dirname, '..', 'public');

it('builds absolute canonical urls without query or fragment', () => {
  expect(canonicalUrl('/pricing?x=1#a')).toBe(`${SITE_URL}/pricing`);
  expect(canonicalUrl('/')).toBe(`${SITE_URL}/`);
});

it('gives the public welcome screen complete landing metadata with the root canonical', () => {
  expect(getSeoMetadata('/onboarding')).toEqual({
    title: 'SafeDose | Syringe unit and reconstitution calculator',
    description: 'SafeDose helps you work out syringe units and reconstitution doses. Education only, not medical advice.',
    canonicalPath: '/',
  });
});

it('ships a text robots.txt that points at the sitemap', () => {
  const robots = fs.readFileSync(path.join(publicDir, 'robots.txt'), 'utf8');
  expect(robots).not.toMatch(/<html/i);
  expect(robots).toContain(`Sitemap: ${SITE_URL}/sitemap.xml`);
});

it('lists the public routes in the sitemap', () => {
  const xml = fs.readFileSync(path.join(publicDir, 'sitemap.xml'), 'utf8');
  for (const route of ['/', '/dosing-problem', '/pricing', '/privacy', '/terms', '/support', '/institutions', '/changelog']) {
    expect(xml).toContain(`<loc>${SITE_URL}${route}</loc>`);
  }
});

it('provides search metadata for the institutional information page', () => {
  expect(getSeoMetadata('/institutions')).toEqual({
    title: 'SafeDose for care and education teams',
    description: 'Learn how clinics, university health programs, and school nurses can share SafeDose as an educational measurement aid.',
  });
});
