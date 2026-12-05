import React from 'react';
import { render, screen } from '@testing-library/react-native';

let mockRouteToRender = '';

jest.mock('expo-router', () => {
  const React = require('react');

  function Tabs({ children }: { children: React.ReactNode }) {
    const routes = React.Children.toArray(children)
      .filter(React.isValidElement)
      .map((child: React.ReactElement<{ name: string }>) => child.props.name);

    if (!routes.includes(mockRouteToRender)) throw new Error(`Missing tab route: ${mockRouteToRender}`);
    throw new Error(`Render failure in ${mockRouteToRender}`);
  }

  Tabs.Screen = () => null;
  return { Tabs };
});

jest.mock('lucide-react-native', () => ({
  Camera: () => null,
  History: () => null,
  BookOpen: () => null,
  Settings: () => null,
}));

import TabLayout from '../app/(tabs)/_layout';

describe('tab route error boundary coverage', () => {
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

  afterAll(() => consoleError.mockRestore());

  it.each(['new-dose', 'reference', 'logs', 'settings'])(
    'shows recovery UI when %s throws while rendering',
    route => {
      mockRouteToRender = route;
      render(<TabLayout />);

      expect(screen.getByText('Something went wrong')).toBeTruthy();
      expect(screen.getByText('Please try again.')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    },
  );
});
