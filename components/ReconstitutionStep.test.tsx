import React from 'react';
import { Platform } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';
import ReconstitutionStep from './ReconstitutionStep';

describe('ReconstitutionStep', () => {
  const originalPlatform = Object.getOwnPropertyDescriptor(Platform, 'OS');

  afterEach(() => {
    if (originalPlatform) {
      Object.defineProperty(Platform, 'OS', originalPlatform);
    }
  });

  it('renders the current value, guidance, and all preset volumes', () => {
    const screen = render(
      <ReconstitutionStep solutionVolume="3" setSolutionVolume={jest.fn()} />,
    );

    expect(screen.getByText('Solution Volume')).toBeTruthy();
    expect(screen.getByText('(e.g., total solution volume in the vial)')).toBeTruthy();
    expect(
      screen.getByText('This volume is needed to calculate the concentration of the medication.'),
    ).toBeTruthy();
    expect(screen.getByLabelText('Solution volume in mL').props.value).toBe('3');
    expect(screen.getAllByRole('button').map((button) => button.props.accessibilityLabel)).toEqual([
      '1 ml',
      '2 ml',
      '3 ml',
      '5 ml',
    ]);
  });

  it('marks only the matching preset as selected', () => {
    const screen = render(
      <ReconstitutionStep solutionVolume="2" setSolutionVolume={jest.fn()} />,
    );

    expect(screen.getByLabelText('2 ml').props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByText('2 ml').props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ color: '#ffffff', fontWeight: 'bold' })]),
    );

    for (const volume of ['1', '3', '5']) {
      expect(screen.getByLabelText(`${volume} ml`).props.accessibilityState).toEqual({
        selected: false,
      });
    }

    const customValueScreen = render(
      <ReconstitutionStep solutionVolume="2.5" setSolutionVolume={jest.fn()} />,
    );

    for (const volume of ['1', '2', '3', '5']) {
      expect(customValueScreen.getByLabelText(`${volume} ml`).props.accessibilityState).toEqual({
        selected: false,
      });
    }
  });

  it('selects preset volumes and forwards custom input', () => {
    const setSolutionVolume = jest.fn();
    const screen = render(
      <ReconstitutionStep solutionVolume="" setSolutionVolume={setSolutionVolume} />,
    );

    fireEvent.press(screen.getByLabelText('5 ml'));
    fireEvent.changeText(screen.getByLabelText('Solution volume in mL'), '2.5');

    expect(setSolutionVolume.mock.calls).toEqual([['5'], ['2.5']]);
  });

  it('uses native copy and numeric keyboard outside the web platform', () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });

    const screen = render(
      <ReconstitutionStep solutionVolume="" setSolutionVolume={jest.fn()} />,
    );

    expect(
      screen.getByText('How much liquid (ml) does the medication contain?'),
    ).toBeTruthy();
    expect(screen.getByLabelText('Solution volume in mL').props.keyboardType).toBe('numeric');
  });

  it('shows required copy and a decimal keyboard on web', () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });

    const screen = render(
      <ReconstitutionStep solutionVolume="" setSolutionVolume={jest.fn()} />,
    );

    expect(
      screen.getByText('How much liquid (ml) does the medication contain? (required)'),
    ).toBeTruthy();
    expect(screen.getByLabelText('Solution volume in mL').props.keyboardType).toBe('decimal-pad');
    expect(screen.getByLabelText('Solution volume in mL').props['aria-required']).toBe(true);
  });
});
