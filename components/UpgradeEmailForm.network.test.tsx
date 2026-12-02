import React from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { NETWORK_RETRY_MESSAGE, networkRequest } from '../lib/networkRequest';
import UpgradeEmailForm from './UpgradeEmailForm';

jest.mock('react-native-css-interop/jsx-runtime', () => jest.requireActual('react/jsx-runtime'));
jest.mock('expo-router', () => ({ Link: 'Link' }));
jest.mock('react-native', () => ({ ...jest.requireActual('../__mocks__/react-native') }));
jest.mock('../lib/apiBase', () => ({ getApiBaseUrl: () => 'https://example.test' }));
jest.mock('../lib/networkRequest', () => ({
  ...jest.requireActual('../lib/networkRequest'),
  networkRequest: jest.fn(),
}));

const request = jest.mocked(networkRequest);
let renderer: ReactTestRenderer;

afterEach(() => {
  act(() => renderer.unmount());
  jest.clearAllMocks();
});

it.each([
  ['429', 429],
  ['500', 500],
  ['503', 503],
  ['offline', undefined],
])('keeps the email and shows a visible Retry state after %s', async (_label, status) => {
  request
    .mockResolvedValueOnce({ ok: true, json: async () => ({ enabled: true }) } as Response)
    .mockRejectedValueOnce(Object.assign(new Error(NETWORK_RETRY_MESSAGE), { status }));
  await act(async () => {
    renderer = create(<UpgradeEmailForm getIdToken={async () => 'token'} onClose={jest.fn()} />);
  });
  const input = renderer.root.findByType('TextInput' as any);
  act(() => input.props.onChangeText('person@example.test'));
  const button = renderer.root.findByType('TouchableOpacity' as any);
  await act(async () => button.props.onPress());

  expect(renderer.root.findByType('TextInput' as any).props.value).toBe('person@example.test');
  expect(renderer.root.findAllByType('Text' as any).map(node => node.props.children)).toContain(NETWORK_RETRY_MESSAGE);
  expect(renderer.root.findAllByType('Text' as any).map(node => node.props.children)).toContain('Retry');
});
