import React from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import SuccessScreen from '../app/success';
import { router } from 'expo-router';
import { billingRequest } from '../lib/subscriptionStatus';

let mockParams: { session_id?: string } = { session_id: 'test-session' };
let mockUser: { isAnonymous?: boolean } | null = { isAnonymous: false };
jest.mock('react-native-css-interop/jsx-runtime', () => jest.requireActual('react/jsx-runtime'));
jest.mock('react-native', () => jest.requireActual('../__mocks__/react-native'));
jest.mock('expo-router', () => {
  const router = { push: jest.fn(), replace: jest.fn() };
  return { Link: 'Link', router, useLocalSearchParams: () => mockParams };
});
jest.mock('../lib/subscriptionStatus', () => ({ billingRequest: jest.fn() }));
jest.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));
const mockLogAnalytics = jest.fn();
jest.mock('../lib/analytics', () => ({
  logAnalyticsEvent: (...args: unknown[]) => mockLogAnalytics(...args),
  ANALYTICS_EVENTS: { CHECKOUT_SUCCESS: 'checkout_success' },
}));

function renderScreen() {
  let renderer!: ReactTestRenderer;
  act(() => { renderer = create(<SuccessScreen />); });
  return renderer;
}
function renderedText(renderer: ReactTestRenderer) {
  return renderer.root.findAllByType('Text' as any)
    .map(node => React.Children.toArray(node.props.children).join('')).join('\n');
}
beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { session_id: 'test-session' };
  mockUser = { isAnonymous: false };
});

afterEach(() => {
  // Individual renderers are unmounted by each test after assertions.
});

it.each([
  ['pending', 'Photo Scan will activate when Stripe confirms payment.'],
  ['active', 'Photo Scan is active'],
  ['inactive', 'Photo Scan is inactive'],
  ['unavailable', 'Photo Scan status unavailable'],
])('uses Photo Scan wording for %s checkout', async (status, expected) => {
  if (status === 'unavailable') {
    (billingRequest as jest.Mock).mockRejectedValueOnce(new Error('Unavailable'));
  } else {
    (billingRequest as jest.Mock).mockResolvedValueOnce({ status });
  }

  let renderer!: ReactTestRenderer;
  await act(async () => { renderer = create(<SuccessScreen />); });
  const text = renderedText(renderer);
  expect(text).toContain(expected);
  if (status === 'active') expect(text).toContain('Your SafeDose account now has unlimited photo scans.');
  expect(mockLogAnalytics).toHaveBeenCalledTimes(status === 'active' ? 1 : 0);
  if (status === 'active') expect(mockLogAnalytics).toHaveBeenCalledWith('checkout_success');
  expect(text).not.toMatch(/photo checks?/i);
  expect(text).not.toContain('Sign in');
  act(() => renderer.unmount());
});

it('offers a user-triggered retry when subscription status is unavailable', async () => {
  (billingRequest as jest.Mock).mockRejectedValueOnce(new Error('Unavailable'))
    .mockResolvedValueOnce({ status: 'active' });

  let renderer!: ReactTestRenderer;
  await act(async () => { renderer = create(<SuccessScreen />); });
  expect(renderedText(renderer)).toContain('Photo Scan status unavailable');
  const retry = renderer.root.findAllByType('TouchableOpacity' as any)
    .find(node => renderedTextFrom(node) === 'Check again');
  expect(retry).toBeDefined();
  await act(async () => { retry!.props.onPress(); });
  expect(renderedText(renderer)).toContain('Photo Scan is active');
  expect(billingRequest).toHaveBeenCalledTimes(2);
  expect(mockLogAnalytics.mock.calls.filter(([event]) => event === 'checkout_success')).toHaveLength(1);
  act(() => renderer.unmount());
});

it('shows sign in and support to a guest and carries the checkout session to sign in', () => {
  mockUser = { isAnonymous: true };
  const renderer = renderScreen();
  expect(renderedText(renderer)).toContain('Sign in');
  const signIn = renderer.root.findAllByType('TouchableOpacity' as any)
    .find(node => renderedTextFrom(node) === 'Sign in');
  expect(signIn).toBeDefined();
  act(() => signIn!.props.onPress());
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/login',
    params: { from: 'success', session_id: 'test-session' },
  });
  const supportLink = renderer.root.findByType('Link' as any);
  expect(supportLink.props.children).toBe('Support');
  expect(supportLink.props.href).toBe('/support');
  act(() => renderer.unmount());
});

function renderedTextFrom(node: any) {
  return node.findAllByType('Text').map((text: any) => React.Children.toArray(text.props.children).join('')).join('');
}
