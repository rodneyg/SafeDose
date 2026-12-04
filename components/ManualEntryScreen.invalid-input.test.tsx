import React from 'react';
import { Platform } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';
import ManualEntryScreen from './ManualEntryScreen';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, key) => String(key) }));
jest.mock('../lib/utils', () => ({ isMobileWeb: false }));
jest.mock('../lib/analytics', () => ({ logAnalyticsEvent: jest.fn(), ANALYTICS_EVENTS: {} }));
jest.mock('./CustomProgressBar', () => 'CustomProgressBar');
jest.mock('./MedicationSourceStep', () => 'MedicationSourceStep');
jest.mock('./ReconstitutionStep', () => 'ReconstitutionStep');
jest.mock('./SyringeStep', () => 'SyringeStep');
jest.mock('./PreDoseConfirmationStep', () => 'PreDoseConfirmationStep');
jest.mock('./FinalResultDisplay', () => 'FinalResultDisplay');
jest.mock('./DosingPresets', () => 'DosingPresets');

type TestedStep = 'dose' | 'medicationSource' | 'concentrationInput' | 'totalAmountInput' | 'reconstitution';

function renderStep(
  manualStep: TestedStep,
  value: string,
  overrides: Partial<React.ComponentProps<typeof ManualEntryScreen>> = {},
) {
  const props = {
    manualStep,
    dose: manualStep === 'dose' ? value : '5',
    setDose: jest.fn(),
    unit: 'mg',
    setUnit: jest.fn(),
    substanceName: '',
    setSubstanceName: jest.fn(),
    medicationInputType: 'concentration',
    setMedicationInputType: jest.fn(),
    concentrationAmount: manualStep === 'concentrationInput' ? value : '10',
    setConcentrationAmount: jest.fn(),
    concentrationUnit: 'mg/ml',
    setConcentrationUnit: jest.fn(),
    totalAmountUnit: 'mg',
    setTotalAmountUnit: jest.fn(),
    totalAmount: manualStep === 'totalAmountInput' ? value : '50',
    setTotalAmount: jest.fn(),
    solutionVolume: manualStep === 'reconstitution' ? value : '5',
    setSolutionVolume: jest.fn(),
    manualSyringe: { type: 'Standard', volume: '1 ml' },
    setManualSyringe: jest.fn(),
    doseValue: null,
    calculatedVolume: null,
    recommendedMarking: null,
    calculationError: null,
    formError: null,
    substanceNameHint: null,
    setSubstanceNameHint: jest.fn(),
    concentrationHint: null,
    setConcentrationHint: jest.fn(),
    totalAmountHint: null,
    setTotalAmountHint: jest.fn(),
    syringeHint: null,
    setSyringeHint: jest.fn(),
    handleNextDose: jest.fn(),
    handleNextMedicationSource: jest.fn(),
    handleNextConcentrationInput: jest.fn(),
    handleNextTotalAmountInput: jest.fn(),
    handleNextReconstitution: jest.fn(),
    handleCalculateFinal: jest.fn(),
    handleNextPreDoseConfirmation: jest.fn(),
    handleBack: jest.fn(),
    handleStartOver: jest.fn(),
    setScreenStep: jest.fn(),
    handleGoToFeedback: jest.fn(),
    lastActionType: 'manual',
    ...overrides,
  } as React.ComponentProps<typeof ManualEntryScreen>;

  return { screen: render(<ManualEntryScreen {...props} />), props };
}

describe('native manual entry input validation', () => {
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it.each(['', '0', '-1', 'not a number', 'NaN', 'Infinity'])(
    'blocks malformed dose input %p and shows an error',
    value => {
      const { screen, props } = renderStep('dose', value);

      expect(screen.getByRole('alert').props.children).toBe('Enter a dose greater than zero.');
      fireEvent.press(screen.getByRole('button', { name: 'Next step' }));
      expect(props.handleNextDose).not.toHaveBeenCalled();
      expect(screen.UNSAFE_queryByType('FinalResultDisplay' as any)).toBeNull();
    },
  );

  it.each(['', '0', '-1', 'not a number', 'NaN', 'Infinity'])(
    'blocks malformed concentration input %p and shows an error',
    value => {
      const { screen, props } = renderStep('concentrationInput', value);

      expect(screen.getByRole('alert').props.children).toBe('Enter a concentration greater than zero.');
      fireEvent.press(screen.getByRole('button', { name: 'Next step' }));
      expect(props.handleNextConcentrationInput).not.toHaveBeenCalled();
      expect(screen.UNSAFE_queryByType('FinalResultDisplay' as any)).toBeNull();
    },
  );

  it.each(['', '0', '-1', 'not a number', 'NaN', 'Infinity'])(
    'blocks malformed total amount input %p and shows an error',
    value => {
      const { screen, props } = renderStep('totalAmountInput', value);

      expect(screen.getByRole('alert').props.children).toBe('Enter a total amount greater than zero.');
      fireEvent.press(screen.getByRole('button', { name: 'Next step' }));
      expect(props.handleNextTotalAmountInput).not.toHaveBeenCalled();
      expect(screen.UNSAFE_queryByType('FinalResultDisplay' as any)).toBeNull();
    },
  );

  it.each(['', '0', '-1', 'not a number', 'NaN', 'Infinity'])(
    'blocks malformed solution volume %p and shows an error',
    value => {
      const { screen, props } = renderStep('reconstitution', value);

      expect(screen.getByRole('alert').props.children).toBe('Enter a solution volume greater than zero.');
      fireEvent.press(screen.getByRole('button', { name: 'Next step' }));
      expect(props.handleNextReconstitution).not.toHaveBeenCalled();
      expect(screen.UNSAFE_queryByType('FinalResultDisplay' as any)).toBeNull();
    },
  );

  it.each([
    ['dose', 'handleNextDose'],
    ['concentrationInput', 'handleNextConcentrationInput'],
    ['totalAmountInput', 'handleNextTotalAmountInput'],
    ['reconstitution', 'handleNextReconstitution'],
  ] as const)('allows a positive decimal on the %s step', (step, handler) => {
    const { screen, props } = renderStep(step, '0.5');

    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Next step' }));
    expect(props[handler]).toHaveBeenCalledTimes(1);
  });

  it('blocks an incompatible concentration unit and shows the compatibility error', () => {
    const { screen, props } = renderStep('concentrationInput', '10', {
      unit: 'units',
      concentrationUnit: 'mg/ml',
    });

    expect(screen.getByRole('alert').props.children).toContain('Incompatible units');
    fireEvent.press(screen.getByRole('button', { name: 'Next step' }));
    expect(props.handleNextConcentrationInput).not.toHaveBeenCalled();
    expect(screen.UNSAFE_queryByType('FinalResultDisplay' as any)).toBeNull();
  });

  it('explains how to continue when no vial label format is selected', () => {
    const { screen, props } = renderStep('medicationSource', '', {
      medicationInputType: null,
    });

    expect(screen.getByRole('alert').props.children).toBe(
      'Select the format shown on your vial label to continue.',
    );
    fireEvent.press(screen.getByRole('button', { name: 'Next step' }));
    expect(props.handleNextMedicationSource).not.toHaveBeenCalled();
  });

  it('allows the first-dose flow to continue after a vial label format is selected', () => {
    const { screen, props } = renderStep('medicationSource', '', {
      medicationInputType: 'totalAmount',
    });

    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Next step' }));
    expect(props.handleNextMedicationSource).toHaveBeenCalledTimes(1);
  });
});
