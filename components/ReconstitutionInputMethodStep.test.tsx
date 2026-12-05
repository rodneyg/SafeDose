import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { Text } from 'react-native';
import ReconstitutionInputMethodStep from './ReconstitutionInputMethodStep';

jest.mock('lucide-react-native', () => ({
  Camera: ({ color, size }: { color: string; size: number }) => (
    <Text testID="camera-icon">{`${color}:${size}`}</Text>
  ),
  Edit3: ({ color, size }: { color: string; size: number }) => (
    <Text testID="edit-icon">{`${color}:${size}`}</Text>
  ),
}));

describe('ReconstitutionInputMethodStep', () => {
  it('shows both methods and reports each selection when scanning is available', () => {
    const onSelectMethod = jest.fn();
    const screen = render(
      <ReconstitutionInputMethodStep
        selectedMethod={null}
        onSelectMethod={onSelectMethod}
      />,
    );

    expect(screen.getByText('Scan Vial Label')).toBeTruthy();
    expect(screen.getByText('Enter Manually')).toBeTruthy();
    expect(onSelectMethod).not.toHaveBeenCalled();

    fireEvent.press(screen.getByText('Scan Vial Label'));
    fireEvent.press(screen.getByText('Enter Manually'));

    expect(onSelectMethod.mock.calls).toEqual([['scan'], ['manual']]);
  });

  it.each([
    ['scan', 'camera-icon', '#fff:32', 'edit-icon', '#007AFF:32'],
    ['manual', 'edit-icon', '#fff:32', 'camera-icon', '#007AFF:32'],
  ] as const)(
    'uses selected colors for the %s method',
    (selectedMethod, selectedIcon, selectedColor, otherIcon, otherColor) => {
      const screen = render(
        <ReconstitutionInputMethodStep
          selectedMethod={selectedMethod}
          onSelectMethod={jest.fn()}
        />,
      );

      expect(screen.getByTestId(selectedIcon).props.children).toBe(selectedColor);
      expect(screen.getByTestId(otherIcon).props.children).toBe(otherColor);
    },
  );

  it('hides scanning and auto-selects manual when scanning is disabled', () => {
    const onSelectMethod = jest.fn();
    const screen = render(
      <ReconstitutionInputMethodStep
        selectedMethod={null}
        onSelectMethod={onSelectMethod}
        scanDisabled
      />,
    );

    expect(screen.queryByText('Scan Vial Label')).toBeNull();
    expect(screen.queryByTestId('camera-icon')).toBeNull();
    expect(screen.getByText('Enter Manually')).toBeTruthy();
    expect(onSelectMethod).toHaveBeenCalledTimes(1);
    expect(onSelectMethod).toHaveBeenCalledWith('manual');
  });

  it('does not override an existing selection when scanning is disabled', () => {
    const onSelectMethod = jest.fn();

    render(
      <ReconstitutionInputMethodStep
        selectedMethod="manual"
        onSelectMethod={onSelectMethod}
        scanDisabled
      />,
    );

    expect(onSelectMethod).not.toHaveBeenCalled();
  });

  it('auto-selects manual when scanning becomes disabled after render', () => {
    const onSelectMethod = jest.fn();
    const screen = render(
      <ReconstitutionInputMethodStep
        selectedMethod={null}
        onSelectMethod={onSelectMethod}
      />,
    );

    screen.rerender(
      <ReconstitutionInputMethodStep
        selectedMethod={null}
        onSelectMethod={onSelectMethod}
        scanDisabled
      />,
    );

    expect(screen.queryByText('Scan Vial Label')).toBeNull();
    expect(onSelectMethod).toHaveBeenCalledTimes(1);
    expect(onSelectMethod).toHaveBeenCalledWith('manual');
  });
});
