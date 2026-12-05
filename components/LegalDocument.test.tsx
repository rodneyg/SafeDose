import React from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import LegalDocument from './LegalDocument';

jest.mock('react-native-css-interop/jsx-runtime', () => jest.requireActual('react/jsx-runtime'));
jest.mock('react-native', () => jest.requireActual('../__mocks__/react-native'));
jest.mock('expo-router', () => ({ Link: 'Link' }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView' }));

let renderer: ReactTestRenderer | undefined;

function renderDocument(sections: readonly { title: string; body: string }[] = []) {
  act(() => {
    renderer = create(<LegalDocument title="Privacy Policy" sections={sections} />);
  });
  return renderer;
}

afterEach(() => {
  if (renderer) act(() => renderer?.unmount());
  renderer = undefined;
});

it('renders the document metadata and pricing link', () => {
  const document = renderDocument();
  const link = document.root.findByType('Link' as any);
  const text = document.root.findAllByType('Text' as any);

  expect(link.props).toMatchObject({ href: '/pricing', children: 'Back to pricing' });
  expect(text.map(node => node.props.children)).toEqual([
    'Privacy Policy',
    'Effective November 18, 2026',
  ]);
  expect(text[0].props.accessibilityRole).toBe('header');
});

it('renders every section in order with accessible headings', () => {
  const sections = [
    { title: 'Information we collect', body: 'Details about collected information.' },
    { title: 'How we use information', body: 'Details about information use.' },
  ] as const;

  const text = renderDocument(sections).root.findAllByType('Text' as any);

  expect(text.map(node => node.props.children)).toEqual([
    'Privacy Policy',
    'Effective November 18, 2026',
    'Information we collect',
    'Details about collected information.',
    'How we use information',
    'Details about information use.',
  ]);
  expect(text.filter(node => node.props.accessibilityRole === 'header')
    .map(node => node.props.children)).toEqual([
    'Privacy Policy',
    'Information we collect',
    'How we use information',
  ]);
});

it('renders no section content when sections is empty', () => {
  const text = renderDocument([]).root.findAllByType('Text' as any);

  expect(text).toHaveLength(2);
  expect(text.some(node => node.props.children === undefined)).toBe(false);
});
