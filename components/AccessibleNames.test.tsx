import React from 'react';
import { Platform } from 'react-native';
import { render } from '@testing-library/react-native';
import ConfirmationModal from './ConfirmationModal';
import DatePickerSelect from './ui/DatePickerSelect';
import ReconstitutionInputMethodStep from './ReconstitutionInputMethodStep';
import ReconstitutionStep from './ReconstitutionStep';

jest.mock('react-native-picker-select', () => 'NativePicker');
jest.mock('lucide-react-native', () => ({ ChevronDown: 'ChevronDown', Camera: 'Camera', Edit3: 'Edit3' }));
jest.mock('../lib/utils', () => ({ isMobileWeb: false }));

it('exposes the selected year in the closed date picker button name', () => {
  Platform.OS = 'web';
  const screen = render(
    <DatePickerSelect
      label="Year"
      value="1990"
      onValueChange={jest.fn()}
      items={[{ label: '1990', value: '1990' }]}
    />,
  );

  expect(screen.getByRole('button', { name: 'Year, 1990' })).toBeTruthy();
});

it('exposes the confirmation title as the web dialog name', () => {
  Platform.OS = 'web';
  const screen = render(
    <ConfirmationModal
      visible
      title="Sign Out"
      message="Are you sure you want to sign out?"
      onCancel={jest.fn()}
      onConfirm={jest.fn()}
    />,
  );

  expect(screen.UNSAFE_getByType(require('react-native').Modal).props.accessibilityLabel).toBe('Sign Out');
});

it('names the reconstitution volume input and preset buttons', () => {
  const screen = render(<ReconstitutionStep solutionVolume="2" setSolutionVolume={jest.fn()} />);

  expect(screen.getByLabelText('Solution volume in mL').props['aria-required']).toBe(true);
  expect(screen.getByRole('button', { name: '2 ml' }).props.accessibilityState).toEqual({ selected: true });
  expect(screen.getByRole('button', { name: '5 ml' }).props.accessibilityState).toEqual({ selected: false });
});

it('names both reconstitution input method buttons and exposes selection', () => {
  const screen = render(
    <ReconstitutionInputMethodStep selectedMethod="manual" onSelectMethod={jest.fn()} />,
  );

  expect(screen.getByRole('button', { name: 'Scan vial label' }).props).toMatchObject({ accessibilityState: { selected: false } });
  expect(screen.getByRole('button', { name: 'Enter vial information manually' }).props).toMatchObject({
    'aria-pressed': true,
    accessibilityState: { selected: true },
  });
});
