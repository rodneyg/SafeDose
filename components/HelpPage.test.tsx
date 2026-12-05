import React from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';
import HelpPage, { helpLinkStyle } from './HelpPage';

jest.mock('expo-router', () => ({ Link: 'Link' }));

let renderer: ReactTestRenderer | undefined;

afterEach(() => {
  act(() => renderer?.unmount());
  renderer = undefined;
});

function renderHelpPage(children: React.ReactNode = <Text>Extra help</Text>) {
  act(() => {
    renderer = create(
      <HelpPage
        title="Help title"
        backHref="/support"
        backLabel="Back to support"
        description="Helpful description"
      >
        {children}
      </HelpPage>,
    );
  });

  return renderer!.root;
}

it('renders the supplied heading, description, and children', () => {
  const root = renderHelpPage();

  expect(root.findByProps({ children: 'Help title' }).props.accessibilityRole).toBe('header');
  expect(root.findByProps({ children: 'Helpful description' })).toBeTruthy();
  expect(root.findByProps({ children: 'Extra help' })).toBeTruthy();
});

it('forwards the back link destination, label, and shared style', () => {
  const root = renderHelpPage();
  const link = root.findByType('Link' as any);

  expect(link.props).toMatchObject({
    href: '/support',
    children: 'Back to support',
    style: helpLinkStyle,
  });
  expect(helpLinkStyle).toMatchObject({
    alignSelf: 'flex-start',
    textDecorationLine: 'underline',
  });
});

it('renders multiple child elements in their supplied order', () => {
  const root = renderHelpPage(
    <>
      <Text>First option</Text>
      <Text>Second option</Text>
    </>,
  );
  const serialized = JSON.stringify(renderer!.toJSON());

  expect(root.findByProps({ children: 'First option' })).toBeTruthy();
  expect(root.findByProps({ children: 'Second option' })).toBeTruthy();
  expect(serialized.indexOf('First option')).toBeLessThan(serialized.indexOf('Second option'));
});
