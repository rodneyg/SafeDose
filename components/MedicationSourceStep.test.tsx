import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import MedicationSourceStep from './MedicationSourceStep';

const createProps = (
  overrides: Partial<React.ComponentProps<typeof MedicationSourceStep>> = {},
): React.ComponentProps<typeof MedicationSourceStep> => ({
  substanceName: '',
  setSubstanceName: jest.fn(),
  setSubstanceNameHint: jest.fn(),
  substanceNameHint: null,
  medicationInputType: null,
  setMedicationInputType: jest.fn(),
  ...overrides,
});

describe('MedicationSourceStep', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('updates the substance name, clears its hint, and renders the current hint', () => {
    const setSubstanceName = jest.fn();
    const setSubstanceNameHint = jest.fn();
    const screen = render(
      <MedicationSourceStep
        {...createProps({
          substanceName: 'Semaglutide',
          setSubstanceName,
          setSubstanceNameHint,
          substanceNameHint: 'Confirm the name from the vial.',
        })}
      />,
    );

    expect(screen.getByText('Confirm the name from the vial.')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Substance name'), 'Tirzepatide');

    expect(setSubstanceName).toHaveBeenCalledWith('Tirzepatide');
    expect(setSubstanceNameHint).toHaveBeenCalledWith(null);
  });

  it('lets the user select either medication source and exposes the selected state', () => {
    const setMedicationInputType = jest.fn();
    const screen = render(
      <MedicationSourceStep
        {...createProps({ medicationInputType: 'concentration', setMedicationInputType })}
      />,
    );

    expect(screen.getByLabelText('Concentration').props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByLabelText('Total Amount').props.accessibilityState).toEqual({ selected: false });

    fireEvent.press(screen.getByTestId('medication-source-total-amount'));
    fireEvent.press(screen.getByTestId('medication-source-concentration'));

    expect(setMedicationInputType.mock.calls).toEqual([['totalAmount'], ['concentration']]);
  });

  it.each([
    ['25', 'mcg', 'concentration'],
    ['6', 'mg', 'totalAmount'],
    ['11', 'units', 'totalAmount'],
  ] as const)('infers %s %s as %s', (dose, unit, expectedType) => {
    const setMedicationInputType = jest.fn();

    render(
      <MedicationSourceStep
        {...createProps({ dose, unit, setMedicationInputType })}
      />,
    );

    expect(setMedicationInputType).toHaveBeenCalledTimes(1);
    expect(setMedicationInputType).toHaveBeenCalledWith(expectedType);
  });

  it.each([
    ['100', 'mcg'],
    ['5', 'mg'],
    ['10', 'units'],
    ['not-a-number', 'mg'],
    [undefined, 'mg'],
    ['20', undefined],
  ] as const)('leaves the source unset for dose=%s and unit=%s', (dose, unit) => {
    const setMedicationInputType = jest.fn();

    render(
      <MedicationSourceStep
        {...createProps({ dose, unit, setMedicationInputType })}
      />,
    );

    expect(setMedicationInputType).not.toHaveBeenCalled();
  });

  it('does not replace an explicit medication source with an inferred one', () => {
    const setMedicationInputType = jest.fn();

    render(
      <MedicationSourceStep
        {...createProps({
          medicationInputType: 'concentration',
          dose: '20',
          unit: 'mg',
          setMedicationInputType,
        })}
      />,
    );

    expect(setMedicationInputType).not.toHaveBeenCalled();
  });
});
