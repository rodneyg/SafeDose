import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import ReconstitutionManualInputStep from './ReconstitutionManualInputStep';

const createProps = () => ({
  peptideAmount: '5',
  onChangePeptideAmount: jest.fn(),
  peptideUnit: 'mg' as const,
  onChangePeptideUnit: jest.fn(),
  targetDose: '250',
  onChangeTargetDose: jest.fn(),
  targetDoseUnit: 'mcg' as const,
  onChangeTargetDoseUnit: jest.fn(),
  preferredVolume: '0.1',
  onChangePreferredVolume: jest.fn(),
  scannedPeptideAmount: null,
  error: null,
});

describe('ReconstitutionManualInputStep', () => {
  it('renders the supplied values and forwards edits for each manual input', () => {
    const props = createProps();
    const screen = render(<ReconstitutionManualInputStep {...props} />);

    expect(screen.getByDisplayValue('250')).toBeTruthy();
    expect(screen.getByDisplayValue('0.1')).toBeTruthy();
    expect(screen.getByDisplayValue('5')).toBeTruthy();

    fireEvent.changeText(screen.getByPlaceholderText('250'), '500');
    fireEvent.changeText(screen.getByPlaceholderText('0.1'), '0.2');
    fireEvent.changeText(screen.getByPlaceholderText('5'), '10');

    expect(props.onChangeTargetDose).toHaveBeenCalledWith('500');
    expect(props.onChangePreferredVolume).toHaveBeenCalledWith('0.2');
    expect(props.onChangePeptideAmount).toHaveBeenCalledWith('10');
  });

  it('forwards target-dose and peptide unit selections', () => {
    const props = createProps();
    const screen = render(<ReconstitutionManualInputStep {...props} />);
    const mgButtons = screen.getAllByText('mg');
    const mcgButtons = screen.getAllByText('mcg');

    fireEvent.press(mgButtons[0]);
    fireEvent.press(mcgButtons[0]);
    fireEvent.press(mgButtons[1]);
    fireEvent.press(mcgButtons[1]);

    expect(props.onChangeTargetDoseUnit.mock.calls).toEqual([['mg'], ['mcg']]);
    expect(props.onChangePeptideUnit.mock.calls).toEqual([['mg'], ['mcg']]);
  });

  it('shows an error only when supplied', () => {
    const props = createProps();
    const screen = render(
      <ReconstitutionManualInputStep {...props} error="Enter a valid target dose." />,
    );

    expect(screen.getByText('Enter a valid target dose.')).toBeTruthy();

    screen.rerender(<ReconstitutionManualInputStep {...props} />);
    expect(screen.queryByText('Enter a valid target dose.')).toBeNull();
  });

  it('uses the scanned amount and locks peptide editing while preserving other inputs', () => {
    const props = createProps();
    const screen = render(
      <ReconstitutionManualInputStep {...props} scannedPeptideAmount="12.5" />,
    );
    const peptideInput = screen.getByPlaceholderText('5');

    expect(screen.getByText('Detected from scan: 12.5 mg')).toBeTruthy();
    expect(peptideInput.props.value).toBe('12.5');
    expect(peptideInput.props.editable).toBe(false);
    expect(peptideInput.props.onChangeText).toBeUndefined();

    fireEvent.changeText(screen.getByPlaceholderText('250'), '750');
    fireEvent.changeText(screen.getByPlaceholderText('0.1'), '0.3');
    expect(props.onChangeTargetDose).toHaveBeenCalledWith('750');
    expect(props.onChangePreferredVolume).toHaveBeenCalledWith('0.3');
    expect(props.onChangePeptideAmount).not.toHaveBeenCalled();
  });
});
