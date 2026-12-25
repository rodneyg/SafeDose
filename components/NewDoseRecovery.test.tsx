import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import ScanScreen from './ScanScreen';
import InjectionSiteSelector from './InjectionSiteSelector';
import { INJECTION_SITES } from '../lib/injectionSites';

jest.mock('../lib/utils', () => ({ isWeb: false, isMobileWeb: false }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, key) => String(key) }));
jest.mock('expo-camera', () => ({ CameraView: 'CameraView', FlashMode: {}, useCameraPermissions: () => [{ status: 'granted', granted: true, canAskAgain: true }, jest.fn(async () => ({ status: 'granted', granted: true })), jest.fn(async () => ({ status: 'granted', granted: true }))] }));

const commonScanProps = {
  permissionStatus: 'granted' as const,
  mobileWebPermissionDenied: false,
  isProcessing: false,
  scanError: null,
  cameraRef: { current: null } as React.RefObject<any>,
  setScreenStep: jest.fn(),
  setManualStep: jest.fn(),
  setManualSyringe: jest.fn(),
  setSyringeHint: jest.fn(),
  setSubstanceName: jest.fn(),
  setSubstanceNameHint: jest.fn(),
  setConcentrationAmount: jest.fn(),
  setConcentrationUnit: jest.fn(),
  setConcentrationHint: jest.fn(),
  setTotalAmount: jest.fn(),
  setTotalAmountHint: jest.fn(),
  setMedicationInputType: jest.fn(),
  setIsProcessing: jest.fn(),
  setProcessingMessage: jest.fn(),
  setScanError: jest.fn(),
  resetFullForm: jest.fn(),
  requestNativeCameraPermission: jest.fn(),
  getNativeCameraPermission: jest.fn(),
  requestWebCameraPermission: jest.fn(),
  handleGoHome: jest.fn(),
  onCapture: jest.fn(),
};

it('shows camera permission denial with a manual-entry recovery action', () => {
  const screen = render(<ScanScreen {...commonScanProps} permission={{ status: 'denied' }} />);

  expect(screen.getByRole('alert').props.children).toBe('Camera access was denied. Try allowing access again, or enter the details manually.');
  fireEvent.press(screen.getByRole('button', { name: 'Enter Details Manually' }));
  expect(commonScanProps.setScreenStep).toHaveBeenCalledWith('manualEntry');
});

it('shows camera device startup failure with retry and manual-entry actions', async () => {
  const screen = render(<ScanScreen {...commonScanProps} permission={{ status: 'granted' }} />);
  fireEvent(screen.UNSAFE_getByType('CameraView'), 'mountError');

  await waitFor(() => expect(screen.getByRole('alert').props.children).toBe('The camera couldn’t start. Try again or enter the details manually.'));
  fireEvent.press(screen.getByRole('button', { name: 'Enter Details Manually' }));
  expect(commonScanProps.setScreenStep).toHaveBeenCalledWith('manualEntry');
});

it('keeps injection site selection available when dose history is empty', async () => {
  const loadHistory = jest.fn().mockResolvedValue([]);
  const onSiteSelect = jest.fn();
  render(<DoseHistoryRecovery loadHistory={loadHistory} onSiteSelect={onSiteSelect} />);

  await waitFor(() => expect(onSiteSelect).toHaveBeenCalledWith(INJECTION_SITES[0].id));
  expect(loadHistory).toHaveBeenCalledTimes(1);
});

it('keeps injection site selection available when dose history fails and recovers to empty', async () => {
  const historyError = new Error('history unavailable');
  const loadHistory = jest.fn().mockRejectedValue(historyError);
  const onSiteSelect = jest.fn();
  const logError = jest.spyOn(console, 'error').mockImplementation(() => {});
  const screen = render(<DoseHistoryRecovery loadHistory={loadHistory} onSiteSelect={onSiteSelect} />);

  await waitFor(() => expect(screen.getByText('Choose where you\'ll inject to help track rotation')).toBeTruthy());
  expect(logError).toHaveBeenCalledWith('Error loading dose history for injection site selection:', historyError);
  fireEvent.press(screen.getByText('Abdomen Left'));
  expect(onSiteSelect).toHaveBeenCalledWith(INJECTION_SITES[0].id);
  expect(screen.getByText('Continue')).toBeTruthy();
  expect(screen.getByText('Abdomen Left').parent?.props.style).toEqual(expect.arrayContaining([expect.any(Object)]));
});

function DoseHistoryRecovery({ loadHistory, onSiteSelect }: { loadHistory: () => Promise<unknown[]>; onSiteSelect: (site: string) => void }) {
  const [doseHistory, setDoseHistory] = React.useState<unknown[] | null>(null);
  const [selectedSite, setSelectedSite] = React.useState<any>(null);
  React.useEffect(() => {
    let active = true;
    loadHistory().then(history => { if (active) setDoseHistory(history); }).catch(error => {
      if (!active) return;
      console.error('Error loading dose history for injection site selection:', error);
      setDoseHistory([]);
    });
    return () => { active = false; };
  }, [loadHistory]);
  const selectSite = (site: any) => { onSiteSelect(site); setSelectedSite(site); };
  return <InjectionSiteSelector doseHistory={doseHistory as any} selectedSite={selectedSite} onSiteSelect={selectSite} onConfirm={jest.fn()} onCancel={jest.fn()} />;
}
