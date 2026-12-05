import React from 'react';
import { render, screen } from '@testing-library/react-native';
import LastCalculationCard from './LastCalculationCard';

describe('LastCalculationCard', () => {
  it('renders every saved calculation value and the safety reminder', () => {
    render(
      <LastCalculationCard
        calculation={{
          vial: '10 mg',
          solutionVolume: '2 mL',
          dose: '0.5 mg',
          draw: 'Draw 10 syringe units',
        }}
      />,
    );

    expect(screen.getByRole('header', { name: 'Last calculation' })).toBeTruthy();
    expect(screen.getByText('Vial strength: 10 mg')).toBeTruthy();
    expect(screen.getByText('Water / solution volume: 2 mL')).toBeTruthy();
    expect(screen.getByText('Dose: 0.5 mg')).toBeTruthy();
    expect(screen.getByText('Draw 10 syringe units')).toBeTruthy();
    expect(
      screen.getByText('Check your current vial and syringe before reusing these values.'),
    ).toBeTruthy();
  });

  it('omits the optional vial strength when it was not saved', () => {
    render(
      <LastCalculationCard
        calculation={{
          vial: null,
          solutionVolume: '1 mL',
          dose: '250 mcg',
          draw: 'Draw 25 syringe units',
        }}
      />,
    );

    expect(screen.queryByText(/Vial strength:/)).toBeNull();
    expect(screen.getByText('Water / solution volume: 1 mL')).toBeTruthy();
    expect(screen.getByText('Dose: 250 mcg')).toBeTruthy();
    expect(screen.getByText('Draw 25 syringe units')).toBeTruthy();
  });

  it('omits the optional solution volume when it is empty', () => {
    render(
      <LastCalculationCard
        calculation={{
          vial: '5 mg',
          solutionVolume: '',
          dose: '1 mg',
          draw: 'Draw 20 syringe units',
        }}
      />,
    );

    expect(screen.getByText('Vial strength: 5 mg')).toBeTruthy();
    expect(screen.queryByText(/Water \/ solution volume:/)).toBeNull();
    expect(screen.getByText('Dose: 1 mg')).toBeTruthy();
    expect(screen.getByText('Draw 20 syringe units')).toBeTruthy();
  });
});
