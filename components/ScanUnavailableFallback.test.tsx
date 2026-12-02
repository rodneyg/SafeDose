import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import ScanUnavailableFallback from './ScanUnavailableFallback';
import { SCAN_UNAVAILABLE_MESSAGE } from '../lib/scan/completeOnServer';

it('shows the safe manual-entry message and offers a user-triggered scan retry', () => {
  const onRetry = jest.fn();
  render(<ScanUnavailableFallback onRetry={onRetry} />);

  expect(screen.getByRole('alert').props.children).toBe(SCAN_UNAVAILABLE_MESSAGE);
  fireEvent.press(screen.getByText('Retry photo scan'));
  expect(onRetry).toHaveBeenCalledTimes(1);
});
