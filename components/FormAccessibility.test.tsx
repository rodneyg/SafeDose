import React from 'react';
import { Platform, Text } from 'react-native';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import LoginScreen from '../app/login';
import SettingsScreen from '../app/(tabs)/settings';
import { signInWithGoogle } from '../lib/googleAuth';
import ConcentrationInputStep from './ConcentrationInputStep';
import DoseInputStep from './DoseInputStep';
import TotalAmountInputStep from './TotalAmountInputStep';
import ReconstitutionManualInputStep from './ReconstitutionManualInputStep';
import ReconstitutionStep from './ReconstitutionStep';
import ManualEntryScreen from './ManualEntryScreen';

jest.mock('react-native-css-interop/jsx-runtime', () => jest.requireActual('react/jsx-runtime'));
jest.mock('react-native', () => jest.requireActual('../__mocks__/react-native'));
jest.mock('expo-router', () => ({
  Link: 'Link',
  useLocalSearchParams: () => ({}),
  useRouter: () => ({}),
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, key) => String(key) }));
jest.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: null, auth: {} }) }));
jest.mock('../lib/hooks/useUsageTracking', () => ({ useUsageTracking: () => ({ usageData: null }) }));
jest.mock('../lib/onboardingState', () => ({}));
jest.mock('../lib/analytics', () => ({ logAnalyticsEvent: jest.fn(), ANALYTICS_EVENTS: {} }));
jest.mock('../lib/googleAuth', () => ({ signInWithGoogle: jest.fn() }));

let renderer: ReactTestRenderer;
function render(element: React.ReactElement) {
  act(() => { renderer = create(element); });
}
function byLabel(accessibilityLabel: string) {
  return renderer.root.findByProps({ accessibilityLabel });
}
function flattenedStyle(accessibilityLabel: string) {
  return require('react-native').StyleSheet.flatten(byLabel(accessibilityLabel).props.style);
}
afterEach(() => { act(() => renderer.unmount()); });

it('finds the prescribed dose by label and exposes the selected unit', () => {
  const setDose = jest.fn();
  const setUnit = jest.fn();
  render(<DoseInputStep dose="" setDose={setDose} unit="mg" setUnit={setUnit} formError={null} />);

  act(() => byLabel('Dose amount').props.onChangeText('5'));
  expect(setDose).toHaveBeenCalledWith('5');
  expect(byLabel('mg').props).toMatchObject({
    accessibilityRole: 'button',
    accessibilityState: { selected: true },
    'aria-pressed': true,
  });
  expect(byLabel('mcg').props['aria-pressed']).toBe(false);
  act(() => byLabel('mcg').props.onPress());
  expect(setUnit).toHaveBeenCalledWith('mcg');
});

it('labels concentration, exposes the selected unit, and marks incompatible units unavailable', () => {
  const setConcentrationAmount = jest.fn();
  render(<ConcentrationInputStep
    concentrationAmount=""
    setConcentrationAmount={setConcentrationAmount}
    concentrationUnit="mg/ml"
    setConcentrationUnit={jest.fn()}
    setConcentrationHint={jest.fn()}
    concentrationHint={null}
    doseUnit="mg"
    formError={null}
  />);

  act(() => byLabel('Concentration amount').props.onChangeText('10'));
  expect(setConcentrationAmount).toHaveBeenCalledWith('10');
  expect(byLabel('mg/ml').props).toMatchObject({
    accessibilityRole: 'button',
    accessibilityState: { selected: true },
    'aria-pressed': true,
  });
  expect(byLabel('mcg/ml').props).toMatchObject({
    accessibilityRole: 'button',
    accessibilityState: { selected: false },
    'aria-pressed': false,
  });
  expect(byLabel('units/ml').props).toMatchObject({
    disabled: true,
    accessibilityState: { disabled: true },
    'aria-disabled': true,
  });
});

it('keeps the vial amount visibly required on web and exposes the selected unit', () => {
  const platform = jest.replaceProperty(Platform, 'OS', 'web');
  const setUnit = jest.fn();
  try {
    render(<TotalAmountInputStep
      totalAmount=""
      setTotalAmount={jest.fn()}
      totalAmountHint={null}
      setTotalAmountHint={jest.fn()}
      unit="mg"
      setUnit={setUnit}
    />);

    const visibleLabels = renderer.root.findAllByType(Text)
      .map(label => React.Children.toArray(label.props.children).join(''));
    expect(visibleLabels).toContain('Total Amount in Vial (required, mg):');
    expect(byLabel('Total amount in vial').props['aria-required']).toBe(true);
    expect(byLabel('Total amount unit').props.accessibilityRole).toBe('radiogroup');
    expect(byLabel('mg').props).toMatchObject({ accessibilityRole: 'radio', 'aria-checked': true });
    expect(byLabel('mcg').props['aria-checked']).toBe(false);
    expect(require('react-native').StyleSheet.flatten(byLabel('mg').props.style)).toMatchObject({ minWidth: 44, minHeight: 44 });
    expect(flattenedStyle('Total amount in vial').minHeight).toBeGreaterThanOrEqual(44);
    act(() => byLabel('mcg').props.onPress());
    expect(setUnit).toHaveBeenCalledWith('mcg');
  } finally {
    platform.restore();
  }
});

it('labels every manual reconstitution input, announces errors, and sizes unit controls', () => {
  render(<ReconstitutionManualInputStep
    peptideAmount="5"
    onChangePeptideAmount={jest.fn()}
    peptideUnit="mg"
    onChangePeptideUnit={jest.fn()}
    targetDose="0.5"
    onChangeTargetDose={jest.fn()}
    targetDoseUnit="mg"
    onChangeTargetDoseUnit={jest.fn()}
    preferredVolume="0.1"
    onChangePreferredVolume={jest.fn()}
    scannedPeptideAmount={null}
    error="Check the entered amounts."
  />);

  for (const label of ['Target dose per injection', 'Preferred injection volume', 'Peptide amount in vial']) {
    expect(byLabel(label).props['aria-required']).toBe(true);
    expect(flattenedStyle(label).minHeight).toBeGreaterThanOrEqual(44);
  }
  expect(byLabel('Target dose unit').props.accessibilityRole).toBe('radiogroup');
  expect(byLabel('Peptide amount unit').props.accessibilityRole).toBe('radiogroup');
  const radios = renderer.root.findAllByProps({ accessibilityRole: 'radio' });
  expect(radios).toHaveLength(4);
  radios.forEach(radio => {
    expect(radio.props.accessibilityLabel).toMatch(/^(mg|mcg)$/);
    expect(require('react-native').StyleSheet.flatten(radio.props.style)).toMatchObject({ minWidth: 44, minHeight: 44 });
  });
  expect(renderer.root.findByProps({ accessibilityRole: 'alert' }).props.accessibilityLiveRegion).toBe('assertive');
});

it('keeps reconstitution volume controls at least 44 points high', () => {
  render(<ReconstitutionStep solutionVolume="1" setSolutionVolume={jest.fn()} />);

  expect(flattenedStyle('Solution volume in mL').minHeight).toBeGreaterThanOrEqual(44);
  for (const label of ['1 ml', '2 ml', '3 ml', '5 ml']) {
    expect(flattenedStyle(label).minHeight).toBeGreaterThanOrEqual(44);
    expect(byLabel(label).props.accessibilityRole).toBe('button');
  }
});

it('announces manual entry errors and gives navigation controls button roles and touch targets', () => {
  const noop = jest.fn();
  render(<ManualEntryScreen {...({
    manualStep: 'reconstitution', dose: '1', setDose: noop, unit: 'mg', setUnit: noop,
    substanceName: '', setSubstanceName: noop, medicationInputType: 'totalAmount', setMedicationInputType: noop,
    concentrationAmount: '', setConcentrationAmount: noop, concentrationUnit: 'mg/ml', setConcentrationUnit: noop,
    totalAmountUnit: 'mg', setTotalAmountUnit: noop, totalAmount: '5', setTotalAmount: noop,
    solutionVolume: '1', setSolutionVolume: noop, manualSyringe: { type: 'Standard', volume: '1 ml' }, setManualSyringe: noop,
    doseValue: null, calculatedVolume: null, recommendedMarking: null, calculationError: null,
    formError: 'Review this step.', substanceNameHint: null, setSubstanceNameHint: noop,
    concentrationHint: null, setConcentrationHint: noop, totalAmountHint: null, setTotalAmountHint: noop,
    syringeHint: null, setSyringeHint: noop, handleNextDose: noop, handleNextMedicationSource: noop,
    handleNextConcentrationInput: noop, handleNextTotalAmountInput: noop, handleNextReconstitution: noop,
    handleCalculateFinal: noop, handleNextPreDoseConfirmation: noop, handleBack: noop, handleStartOver: noop,
    setScreenStep: noop, handleGoToFeedback: noop, lastActionType: 'manual',
  } as any)} />);

  const alert = renderer.root.findByProps({ accessibilityRole: 'alert' });
  expect(alert.props).toMatchObject({ accessibilityLiveRegion: 'assertive', children: 'Review this step.' });
  for (const label of ['Go back to previous step', 'Next step']) {
    expect(byLabel(label).props.accessibilityRole).toBe('button');
    expect(flattenedStyle(label).minHeight).toBeGreaterThanOrEqual(44);
  }
});

it.each([
  ['Settings', SettingsScreen] as const,
  ['Login', LoginScreen] as const,
])('keeps the %s sign-in action named while Google sign-in is busy', async (_screen, Screen) => {
  let finish!: () => void;
  jest.mocked(signInWithGoogle).mockImplementationOnce(() => new Promise(resolve => {
    finish = () => resolve(null);
  }));
  render(<Screen />);

  const label = 'Sign In with Google';
  expect(byLabel(label).props.accessibilityRole).toBe('button');
  let signIn!: Promise<void>;
  act(() => { signIn = byLabel(label).props.onPress(); });
  expect(byLabel(label).props).toMatchObject({ disabled: true, 'aria-busy': true });
  await act(async () => { finish(); await signIn; });
  expect(byLabel(label).props).toMatchObject({ disabled: false, 'aria-busy': false });
});
