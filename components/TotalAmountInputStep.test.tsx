import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { Platform } from 'react-native';
import TotalAmountInputStep from './TotalAmountInputStep';

jest.mock('../lib/utils', () => ({ isMobileWeb: false }));

const originalOS = Platform.OS;

function renderStep(
  overrides: Partial<React.ComponentProps<typeof TotalAmountInputStep>> = {},
) {
  const props: React.ComponentProps<typeof TotalAmountInputStep> = {
    totalAmount: '',
    setTotalAmount: jest.fn(),
    setTotalAmountHint: jest.fn(),
    totalAmountHint: null,
    unit: null,
    setUnit: jest.fn(),
    ...overrides,
  };

  return { props, screen: render(<TotalAmountInputStep {...props} />) };
}

describe('TotalAmountInputStep', () => {
  afterEach(() => {
    Platform.OS = originalOS;
    jest.restoreAllMocks();
  });

  it('renders the empty state with accessible, unchecked unit choices', () => {
    const { screen } = renderStep();

    expect(screen.getByText('Enter Total Amount')).toBeTruthy();
    expect(screen.getByText(/Total Amount in Vial \(select unit\):/)).toBeTruthy();
    expect(screen.UNSAFE_getByProps({
      accessibilityRole: 'radiogroup',
      accessibilityLabel: 'Total amount unit',
    })).toBeTruthy();
    for (const option of ['mg', 'mcg', 'units']) {
      expect(screen.getByRole('radio', { name: option }).props.accessibilityState).toEqual({
        checked: false,
      });
    }
    expect(screen.queryByText(/warning/i)).toBeNull();
    expect(screen.getByText(/Unit is 'select unit'/)).toBeTruthy();
  });

  it('marks the selected unit and sends every unit selection to setUnit', () => {
    const setUnit = jest.fn();
    const { screen } = renderStep({ unit: 'mcg', setUnit });

    expect(screen.getByRole('radio', { name: 'mcg' }).props.accessibilityState).toEqual({
      checked: true,
    });
    expect(screen.getByText('mcg').props.style).toEqual({ fontWeight: '700' });
    expect(screen.getByText(/Unit is 'mcg'/)).toBeTruthy();

    for (const option of ['mg', 'mcg', 'units']) {
      fireEvent.press(screen.getByRole('radio', { name: option }));
    }
    expect(setUnit.mock.calls).toEqual([['mg'], ['mcg'], ['units']]);
  });

  it('updates the amount without clearing an existing validation hint', () => {
    const setTotalAmount = jest.fn();
    const setTotalAmountHint = jest.fn();
    const hint = 'Total amount must be greater than the dose.';
    const { screen } = renderStep({
      totalAmount: '10',
      setTotalAmount,
      setTotalAmountHint,
      totalAmountHint: hint,
      unit: 'mg',
    });

    const input = screen.getByLabelText('Total amount in vial');
    expect(input.props.value).toBe('10');
    expect(screen.getByText(hint)).toBeTruthy();

    fireEvent.changeText(input, '25.5');
    expect(setTotalAmount).toHaveBeenCalledWith('25.5');
    expect(setTotalAmountHint).not.toHaveBeenCalled();
  });

  it.each([
    ['web', 'decimal-pad', /Total Amount in Vial \(required, mg\):/],
    ['ios', 'numeric', /Total Amount in Vial \(mg\):/],
  ] as const)('uses the %s-specific label and keyboard', (os, keyboardType, label) => {
    Platform.OS = os;
    const { screen } = renderStep({ unit: 'mg' });

    expect(screen.getByText(label)).toBeTruthy();
    expect(screen.getByLabelText('Total amount in vial').props.keyboardType).toBe(keyboardType);
  });
});
