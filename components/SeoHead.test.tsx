import React from 'react';
import { Platform } from 'react-native';
import { render } from '@testing-library/react-native';
import SeoHead from './SeoHead';
import { OG_IMAGE_URL, SITE_URL } from '../lib/seo';

let mockPathname = '/';

jest.mock('expo-router', () => ({ usePathname: () => mockPathname }));
jest.mock('expo-router/head', () => {
  const { createElement } = require('react');
  return { __esModule: true, default: ({ children }: { children: unknown }) => createElement('Head', null, children) };
});

const originalOS = Platform.OS;
afterEach(() => {
  Platform.OS = originalOS;
});

function renderAt(pathname: string, os: typeof Platform.OS = 'web') {
  mockPathname = pathname;
  Platform.OS = os;
  return render(<SeoHead />).toJSON() as any;
}

function tags(tree: any) {
  const children = [].concat(tree.children ?? []) as any[];
  return children.map((c) => ({ type: c.type, props: c.props, text: c.children?.join('') }));
}

describe('SeoHead', () => {
  it('renders nothing outside the web', () => {
    expect(renderAt('/pricing', 'ios')).toBeNull();
  });

  it('renders canonical and social tags for a public page', () => {
    const list = tags(renderAt('/pricing'));
    expect(list.find((t) => t.type === 'title')?.text).toBe('Pricing | SafeDose');
    expect(list.find((t) => t.type === 'link')?.props).toMatchObject({
      rel: 'canonical',
      href: `${SITE_URL}/pricing`,
    });
    expect(list.find((t) => t.props?.property === 'og:image')?.props.content).toBe(OG_IMAGE_URL);
    expect(list.find((t) => t.props?.name === 'twitter:card')?.props.content).toBe('summary');
  });

  it('ignores a trailing slash when looking up the page', () => {
    const list = tags(renderAt('/pricing/'));
    expect(list.find((t) => t.type === 'link')?.props.href).toBe(`${SITE_URL}/pricing`);
  });

  it('points the onboarding route at the landing canonical URL', () => {
    const list = tags(renderAt('/onboarding'));
    expect(list.find((t) => t.type === 'link')?.props.href).toBe(`${SITE_URL}/`);
  });

  it('renders only a title for private pages', () => {
    const list = tags(renderAt('/login'));
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ type: 'title', text: 'Sign In | SafeDose' });
  });

  it('renders nothing for an unknown route', () => {
    expect(renderAt('/does-not-exist')).toBeNull();
  });
});
