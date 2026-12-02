import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import EstimatedRemaining from './EstimatedRemaining';
import { loadPrescribedProtocol } from '../lib/prescribedProtocol';

jest.mock('react-native-css-interop/jsx-runtime', () => jest.requireActual('react/jsx-runtime'));
jest.mock('../lib/prescribedProtocol', () => ({
  loadPrescribedProtocol: jest.fn().mockResolvedValue(null),
  upcomingPrescribedDoses: jest.fn(() => []),
}));

const logs = [{
  id: 'dose-1', substanceName: 'Example', dose: 1, unit: 'mg', timestamp: new Date().toISOString(),
}] as any;

let warn: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.mocked(loadPrescribedProtocol).mockResolvedValue(null);
});

afterEach(() => warn.mockRestore());

it('handles a storage read failure and finishes loading', async () => {
  const error = new Error('read unavailable');
  jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(error);
  render(<EstimatedRemaining logs={logs} uid="user-1" />);

  expect(await screen.findByText('Estimated amount remaining')).toBeTruthy();
  expect(warn).toHaveBeenCalledWith('[EstimatedRemaining] Failed to load saved half-lives:', error);
});

it('reports malformed saved data and continues with empty values', async () => {
  jest.mocked(AsyncStorage.getItem).mockResolvedValueOnce('{bad json');
  render(<EstimatedRemaining logs={logs} uid="user-1" />);

  expect(await screen.findByText('Estimated amount remaining')).toBeTruthy();
  expect(warn).toHaveBeenCalledWith('[EstimatedRemaining] Ignoring invalid saved half-lives:', expect.any(SyntaxError));
});

it('handles a storage write failure without an unhandled rejection', async () => {
  const error = new Error('write unavailable');
  jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(error);
  render(<EstimatedRemaining logs={logs} uid="user-1" />);
  await screen.findByText('Estimated amount remaining');
  fireEvent.press(screen.getByRole('button', { name: 'Example' }));

  await act(async () => fireEvent.changeText(screen.getByLabelText('Half-life'), '12'));

  await waitFor(() => expect(warn).toHaveBeenCalledWith('[EstimatedRemaining] Failed to save half-life:', error));
});

it('handles a prescribed protocol load failure', async () => {
  const error = new Error('protocol unavailable');
  jest.mocked(loadPrescribedProtocol).mockRejectedValueOnce(error);
  render(<EstimatedRemaining logs={logs} uid="user-1" />);

  await waitFor(() => expect(warn).toHaveBeenCalledWith('[EstimatedRemaining] Failed to load prescribed protocol:', error));
});
