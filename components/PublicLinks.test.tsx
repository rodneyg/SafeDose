import React from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import PublicLinks from './PublicLinks';

jest.mock('expo-router', () => ({ Link: 'Link' }));

let renderer: ReactTestRenderer;

afterEach(() => {
  act(() => renderer?.unmount());
  renderer = undefined as unknown as ReactTestRenderer;
});

it('links to the institutional information page from public links', () => {
  act(() => { renderer = create(<PublicLinks />); });

  const link = renderer.root.findAllByType('Link' as any)
    .find(({ props }) => props.href === '/institutions');

  expect(link?.props.children).toBe('For organizations');
});
