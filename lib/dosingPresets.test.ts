import AsyncStorage from '@react-native-async-storage/async-storage';
import { deleteDosingPreset, getDosingPresets, MAX_DOSING_PRESETS, saveDosingPreset, DosingPreset } from './dosingPresets';

jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));

const preset: DosingPreset = {
  id: '1', name: 'Morning', dose: '2', unit: 'mg', substanceName: 'Example',
  medicationInputType: 'concentration', concentrationAmount: '4', concentrationUnit: 'mg/ml',
  totalAmount: '', totalAmountUnit: null, solutionVolume: '',
  manualSyringe: { type: 'Standard', volume: '1 ml' },
};

beforeEach(() => {
  jest.resetAllMocks();
  let stored: string | null = null;
  (AsyncStorage.getItem as jest.Mock).mockImplementation(async () => stored);
  (AsyncStorage.setItem as jest.Mock).mockImplementation(async (_key, value) => { stored = value; });
});

it('reports malformed storage and treats it as an empty preset list', async () => {
  const parseError = jest.spyOn(console, 'error').mockImplementation(() => {});
  (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null).mockResolvedValueOnce('{bad');
  await expect(getDosingPresets()).resolves.toEqual([]);
  await expect(getDosingPresets()).resolves.toEqual([]);
  expect(parseError).toHaveBeenCalledWith('Failed to parse stored dosing presets.', expect.any(SyntaxError));
});

it('persists a new preset with its optional notes and reloads the original fields', async () => {
  const notedPreset = { ...preset, notes: 'Test note' };
  await expect(saveDosingPreset(notedPreset)).resolves.toEqual([notedPreset]);
  expect(AsyncStorage.setItem).toHaveBeenCalledWith('@safedose/dosing-presets', JSON.stringify([notedPreset]));
  await expect(getDosingPresets()).resolves.toEqual([notedPreset]);
});

it('keeps the first ten presets when saves overlap and frees a slot on deletion', async () => {
  const presets = Array.from({ length: MAX_DOSING_PRESETS + 1 }, (_, i) => ({ ...preset, id: String(i) }));
  const results = await Promise.all(presets.map(saveDosingPreset));
  expect(results[MAX_DOSING_PRESETS]).toBeNull();
  const stored = presets.slice(0, MAX_DOSING_PRESETS).reverse();
  await expect(getDosingPresets()).resolves.toEqual(stored);
  expect(AsyncStorage.setItem).toHaveBeenCalledTimes(MAX_DOSING_PRESETS);

  await expect(deleteDosingPreset('0')).resolves.toEqual(stored.slice(0, -1));
  await expect(saveDosingPreset(presets[MAX_DOSING_PRESETS])).resolves.toEqual([
    presets[MAX_DOSING_PRESETS],
    ...stored.slice(0, -1),
  ]);
});

it('keeps earlier presets and allows queued saves after a storage write fails', async () => {
  await saveDosingPreset(preset);
  const failedPreset = { ...preset, id: 'failed', name: 'Failed write' };
  const nextPreset = { ...preset, id: 'next', name: 'Next preset' };
  const writeError = new Error('Device storage unavailable');
  (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(writeError);

  const failedSave = saveDosingPreset(failedPreset);
  const queuedSave = saveDosingPreset(nextPreset);

  await expect(failedSave).rejects.toBe(writeError);
  await expect(queuedSave).resolves.toEqual([nextPreset, preset]);
  await expect(getDosingPresets()).resolves.toEqual([nextPreset, preset]);
});

it('lets users remove legacy entries above the limit without hiding or discarding them', async () => {
  const legacy = Array.from({ length: MAX_DOSING_PRESETS + 2 }, (_, i) => ({ ...preset, id: String(i) }));
  await AsyncStorage.setItem('@safedose/dosing-presets', JSON.stringify(legacy));
  await expect(getDosingPresets()).resolves.toEqual(legacy);
  await expect(saveDosingPreset({ ...preset, id: 'new' })).resolves.toBeNull();
  await expect(deleteDosingPreset('0')).resolves.toEqual(legacy.slice(1));
});

it('ignores non-object entries in stored presets so valid presets can still be saved and deleted', async () => {
  const other = { ...preset, id: '2', name: 'Evening' };
  (AsyncStorage.getItem as jest.Mock).mockResolvedValue(JSON.stringify([null, 7, 'x', other]));
  await expect(getDosingPresets()).resolves.toEqual([other]);
  await expect(saveDosingPreset(preset)).resolves.toEqual([preset, other]);
  await expect(deleteDosingPreset('2')).resolves.toEqual([]);
});
