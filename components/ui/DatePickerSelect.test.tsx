import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Modal, Platform } from 'react-native';
import DatePickerSelect from './DatePickerSelect';

jest.mock('react-native-css-interop/jsx-runtime', () => jest.requireActual('react/jsx-runtime'));
jest.mock('react-native-picker-select', () => {
  const React = require('react');
  const { View } = require('react-native');
  return (props: Record<string, unknown>) => <View testID="native-picker" {...props} />;
});
jest.mock('lucide-react-native', () => ({ ChevronDown: (props: Record<string, unknown>) => {
  const React = require('react');
  const { View } = require('react-native');
  return <View testID="chevron" {...props} />;
} }));
jest.mock('@/lib/utils', () => ({ isMobileWeb: false }));

const items = [
  { label: 'January', value: '01' },
  { label: 'February', value: '02' },
];
const originalOS = Platform.OS;

afterEach(() => {
  Platform.OS = originalOS;
  jest.clearAllMocks();
});

describe('native picker', () => {
  beforeEach(() => { Platform.OS = 'ios'; });

  it('passes the value, items, placeholder, and changes through to RNPickerSelect', () => {
    const onValueChange = jest.fn();
    render(<DatePickerSelect label="Month" value="02" items={items} onValueChange={onValueChange} />);

    expect(screen.getByText('Month')).toBeTruthy();
    const picker = screen.getByTestId('native-picker');
    expect(picker.props).toEqual(expect.objectContaining({
      value: '02',
      items,
      disabled: false,
      useNativeAndroidPickerStyle: false,
      placeholder: { label: 'Select month', value: '', color: '#8E8E93' },
    }));

    picker.props.onValueChange('01');
    expect(onValueChange).toHaveBeenCalledWith('01');
  });

  it('honors a custom placeholder and disabled styling', () => {
    render(
      <DatePickerSelect label="Month" value="" items={items} onValueChange={jest.fn()}
        placeholder="Choose a month" disabled error />
    );

    const picker = screen.getByTestId('native-picker');
    expect(picker.props.placeholder.label).toBe('Choose a month');
    expect(picker.props.disabled).toBe(true);
    expect(picker.props.style.inputIOS).toEqual(expect.arrayContaining([
      expect.objectContaining({ color: '#8E8E93' }),
    ]));

    render(picker.props.Icon());
    expect(screen.getByTestId('chevron').props).toEqual(expect.objectContaining({
      size: 18,
      color: '#C7C7CC',
    }));
  });
});

describe('web picker dialog', () => {
  beforeEach(() => { Platform.OS = 'web'; });

  function openDialog() {
    fireEvent.press(screen.getByRole('button', { name: 'Month, February' }));
    const modal = screen.UNSAFE_getByType(Modal);
    act(() => modal.props.onShow());
    return modal;
  }

  it('shows the selected label and selects a different option', () => {
    const onValueChange = jest.fn();
    render(<DatePickerSelect label="Month" value="02" items={items} onValueChange={onValueChange} />);

    expect(screen.getByText('February')).toBeTruthy();
    const modal = openDialog();
    expect(modal.props.accessibilityLabel).toBe('Select month');
    const februaryButtons = screen.getAllByRole('button', { name: 'February' });
    expect(februaryButtons.some(button => button.props.accessibilityState?.selected === true)).toBe(true);

    fireEvent.press(screen.getByRole('button', { name: 'January' }));
    expect(onValueChange).toHaveBeenCalledWith('01');
    expect(screen.queryByRole('button', { name: 'January' })).toBeNull();
  });

  it.each(['cancel button', 'request close'])('closes without changing the value via %s', method => {
    const onValueChange = jest.fn();
    render(<DatePickerSelect label="Month" value="02" items={items} onValueChange={onValueChange} />);
    const modal = openDialog();

    if (method === 'cancel button') fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    else act(() => modal.props.onRequestClose());

    expect(onValueChange).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'January' })).toBeNull();
  });

  it('uses the placeholder and prevents a disabled picker from opening', () => {
    render(<DatePickerSelect label="Month" value="" items={items} onValueChange={jest.fn()} disabled />);

    expect(screen.getByText('Select month')).toBeTruthy();
    const trigger = screen.getByRole('button', { name: 'Month' });
    expect(trigger.props.accessibilityState).toEqual({ disabled: true, expanded: false });
    fireEvent.press(trigger);
    expect(screen.UNSAFE_getByType(Modal).props.visible).toBe(false);
  });
});
