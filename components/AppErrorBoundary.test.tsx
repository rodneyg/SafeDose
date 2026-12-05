import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Button, Text } from 'react-native';
import { AppErrorBoundary } from './AppErrorBoundary';

function ThrowingChild(): React.ReactElement {
  throw new Error('test render failure');
}

describe('AppErrorBoundary', () => {
  it('renders the fallback when a child throws', () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <AppErrorBoundary>
        <ThrowingChild />
      </AppErrorBoundary>,
    );

    expect(screen.getByText('Something went wrong')).toBeTruthy();
    expect(screen.getByText('Please try again.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(consoleError).toHaveBeenCalledWith(
      '[AppErrorBoundary] Unhandled render error',
      expect.any(Error),
      expect.any(Object),
    );

    consoleError.mockRestore();
  });

  it('lets the user retry after the render error is gone', () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    function RecoveringChild({ shouldThrow }: { shouldThrow: boolean }) {
      if (shouldThrow) throw new Error('temporary render failure');
      return <Text>Dose screen restored</Text>;
    }

    function RecoverableHarness() {
      const [shouldThrow, setShouldThrow] = useState(true);
      return (
        <>
          <Button title="Resolve failure" onPress={() => setShouldThrow(false)} />
          <AppErrorBoundary>
            <RecoveringChild shouldThrow={shouldThrow} />
          </AppErrorBoundary>
        </>
      );
    }

    render(<RecoverableHarness />);
    fireEvent.press(screen.getByRole('button', { name: 'Resolve failure' }));
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

    expect(screen.getByText('Dose screen restored')).toBeTruthy();
    consoleError.mockRestore();
  });
});
