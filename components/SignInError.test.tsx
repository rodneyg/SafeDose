import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import SignInError from './SignInError';

describe('SignInError', () => {
  it('shows an accessible sign-in error and retry control', () => {
    render(<SignInError onRetry={jest.fn()} />);

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Could not sign in with Google. Please try again.',
    );
    expect(screen.getByRole('button', { name: 'Retry Google sign in' })).toBeEnabled();
  });

  it('calls onRetry when the retry control is pressed', () => {
    const onRetry = jest.fn();
    render(<SignInError onRetry={onRetry} />);

    fireEvent.press(screen.getByRole('button', { name: 'Retry Google sign in' }));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('does not call onRetry when retry is disabled', () => {
    const onRetry = jest.fn();
    render(<SignInError onRetry={onRetry} disabled />);
    const retryButton = screen.getByRole('button', { name: 'Retry Google sign in' });

    expect(retryButton).toBeDisabled();
    fireEvent.press(retryButton);

    expect(onRetry).not.toHaveBeenCalled();
  });
});
