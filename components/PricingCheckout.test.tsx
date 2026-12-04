import React from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
jest.mock('react-native-css-interop/jsx-runtime', () => jest.requireActual('react/jsx-runtime'));
const mockRedirectUrl = jest.fn();
jest.mock('../lib/checkoutRedirect', () => ({
  ...jest.requireActual('../lib/checkoutRedirect'),
  openCheckoutUrl: (...args: unknown[]) => mockRedirectUrl(...args),
}));
const mockLogAnalytics = jest.fn();
let mockPlatform = 'ios';
let mockOffer: string | undefined;
let mockCheckout: string | undefined;

jest.mock('../lib/analytics', () => ({
  logAnalyticsEvent: (...args: unknown[]) => mockLogAnalytics(...args),
  ANALYTICS_EVENTS: {
    VIEW_PRICING_PAGE: 'view_pricing_page',
    PRICING_VIEWED: 'pricing_viewed',
    CHECKOUT_STARTED: 'checkout_started',
    CHECKOUT_CANCELED: 'checkout_canceled',
    INITIATE_UPGRADE: 'initiate_upgrade',
    UPGRADE_FAILURE: 'upgrade_failure',
  },
}));
jest.mock('../lib/apiBase', () => ({ getApiBaseUrl: () => 'https://example.invalid' }));
jest.mock('../contexts/UserProfileContext', () => ({ useUserProfile: () => ({ profile: null }) }));
let mockUser: { isAnonymous: boolean; getIdToken: () => Promise<string> };
const mockNavigate = jest.fn();
const mockBack = jest.fn();
const mockCanGoBack = jest.fn();
const mockReplace = jest.fn();
jest.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('expo-router', () => ({
  Link: 'Link', router: { back: mockBack, canGoBack: mockCanGoBack, push: mockNavigate, replace: mockReplace }, useLocalSearchParams: () => ({ offer: mockOffer, checkout: mockCheckout }),
}));
jest.mock('./UpgradeEmailForm', () => 'UpgradeEmailForm');
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, key) => String(key) }));
jest.mock('react-native', () => ({
  ...jest.requireActual('../__mocks__/react-native'),
  Platform: { OS: mockPlatform },
  Linking: { openURL: jest.fn() },
  Animated: {
    Value: class { interpolate() { return 1; } }, View: 'View',
    timing: () => ({}), parallel: () => ({ start() {} }), sequence: () => ({ start() {} }),
  },
}));

let renderer: ReactTestRenderer;
const button = () => renderer.root.findAllByType('TouchableOpacity' as any)
  .find(node => node.props.activeOpacity === 0.9)!;
const options = () => renderer.root.findAllByType('TouchableOpacity' as any)
  .filter(node => node.props.accessibilityState || node.props['aria-pressed'] !== undefined);
const selectionState = () => options().map(option =>
  option.props['aria-pressed'] ?? option.props.accessibilityState.selected);
const text = () => renderer.root.findAllByType('Text' as any)
  .map(node => React.Children.toArray(node.props.children).join('')).join('\n');

beforeEach(() => {
  jest.clearAllMocks();
  mockCanGoBack.mockReturnValue(true);
  mockUser = { isAnonymous: false, getIdToken: jest.fn().mockResolvedValue('checkout-test-token') };
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  mockRedirectUrl.mockResolvedValue(undefined);
  jest.spyOn(global, 'fetch').mockRejectedValue(new Error('Unexpected checkout request'));
  mountPricing();
});

function mountPricing() {
  // Keep React shared with the renderer while giving each mount a fresh Stripe cache.
  jest.doMock('react', () => React);
  jest.isolateModules(() => {
    const PricingPage = require('../app/pricing').default;
    act(() => { renderer = create(<PricingPage />); });
  });
}

const originalWindow = global.window;
afterEach(() => {
  act(() => renderer.unmount());
  jest.restoreAllMocks();
  mockPlatform = 'ios';
  mockOffer = undefined;
  mockCheckout = undefined;
  if (originalWindow === undefined) delete (global as any).window;
  else global.window = originalWindow;
});

const maybeLater = () => renderer.root.findAllByType('TouchableOpacity' as any)
  .find(node => node.findAllByType('Text' as any)
    .some(label => React.Children.toArray(label.props.children).join('') === 'Maybe Later'))!;

describe('Maybe Later dismissal', () => {
  beforeEach(() => {
    act(() => renderer.unmount());
    mockPlatform = 'web';
    mountPricing();
  });

  it('exposes Maybe Later as a button on web', () => {
    expect(maybeLater().props.accessibilityRole).toBe('button');
  });

  it('returns to the previous screen when one is available', () => {
    mockCanGoBack.mockReturnValue(true);
    act(() => maybeLater().props.onPress());
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('returns home when pricing was opened directly', () => {
    mockCanGoBack.mockReturnValue(false);
    act(() => maybeLater().props.onPress());
    expect(mockReplace).toHaveBeenCalledWith('/');
    expect(mockBack).not.toHaveBeenCalled();
  });
});

it('does not redirect while browsing pricing', () => {
  expect(mockRedirectUrl).not.toHaveBeenCalled();
  expect(text()).toContain('Get Photo Scan');
  expect(text()).toContain('Unlimited photo scans');
  expect(text()).not.toMatch(/photo checks?/i);
});

it('states the guest scan allowance and the separate log limit', () => {
  expect(text()).toContain('Photo Scan reads vial and syringe photos to fill in details faster. Check every scanned value.');
  expect(text()).toContain('The calculator stays free');
  expect(text()).toContain('Every Free account, including guests, gets 3 free photo scans each month.');
  expect(text()).toContain('Saved dose logs have a separate monthly limit on Free and Photo Scan.');
  expect(text()).toContain('SafeDose does dosing math as a calculator. It does not replace a clinician or pharmacist.');
});

it('shows the exact annual comparison and saving without changing either price', () => {
  expect(text()).toContain('Pay $26.99/year instead of 12 x $2.99 ($35.88). Save $8.89.');
  expect(text()).toContain('Get Photo Scan for $2.99/mo');
});

it('explains how cancellation works', () => {
  expect(text()).toContain('Cancel anytime in Settings. Access continues through the end of your billing period.');
});

it('keeps plan and exit controls labelled with accessible touch targets', () => {
  expect(options().map(option => option.props.accessibilityLabel)).toEqual([
    'Monthly Photo Scan plan, $2.99/month',
    'Yearly Photo Scan plan, $26.99/year',
  ]);
  expect(button().props.accessibilityLabel).toBe('Get Photo Scan for $2.99 per month');
  expect(maybeLater().props.accessibilityLabel).toBe('Maybe later, leave pricing');
  expect(maybeLater().props.style).toEqual(expect.objectContaining({ minHeight: 44, minWidth: 44 }));
});

it('offers the existing email capture on the upgrade screen', async () => {
  const form = renderer.root.findByType('UpgradeEmailForm' as any);
  await expect(form.props.getIdToken()).resolves.toBe('checkout-test-token');
  expect(mockUser.getIdToken).toHaveBeenCalledTimes(1);
});

it('links the pricing footer to subscription settings, legal pages, and support', () => {
  const links = renderer.root.findAllByType('Link' as any);
  expect(links.map(({ props }) => [props.children, props.href])).toEqual([
    ['Manage subscription', '/settings'],
    ['Terms of Service', '/terms'],
    ['Privacy Policy', '/privacy'],
    ['Support', '/support'],
    ['Understanding dosing', '/dosing-problem'],
    ['For organizations', '/institutions'],
  ]);
});

it('requests the checkout URL and redirects to it', async () => {
  (fetch as jest.Mock).mockResolvedValue({ ok: true, status: 200, json: async () => ({ sessionId: 'test-session', url: 'https://checkout.stripe.com/c/pay/test-session' }) });
  await act(async () => { await button().props.onPress(); });
  expect(fetch).toHaveBeenCalledWith('https://example.invalid/api/create-checkout-session', expect.objectContaining({
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer checkout-test-token' },
    body: JSON.stringify({ offerKey: 'photo_check_monthly', successUrl: 'https://example.invalid/success?session_id={CHECKOUT_SESSION_ID}', cancelUrl: 'https://example.invalid/pricing?checkout=canceled', hasTrial: false }),
  }));
  expect(mockLogAnalytics.mock.calls.filter(([event]) => event === 'checkout_started')).toHaveLength(1);
  expect(mockRedirectUrl).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/test-session');
});

it('takes a guest to sign in before loading Stripe', async () => {
  act(() => renderer.unmount());
  mockUser.isAnonymous = true;
  mountPricing();
  expect(text()).toContain('Sign in to link Photo Scan to your account.');
  await act(async () => { await button().props.onPress(); });
  expect(mockNavigate).toHaveBeenCalledWith({
    pathname: '/login', params: { from: 'pricing', offer: 'photo_check_monthly' },
  });
  expect(mockRedirectUrl).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});
it('tracks the pricing view once while keeping the legacy view event on native', () => {
  expect(selectionState()).toEqual([true, false]);
  expect(mockLogAnalytics.mock.calls).toEqual([['pricing_viewed'], ['view_pricing_page']]);
});

it('tracks a checkout cancellation once from the return URL', () => {
  act(() => renderer.unmount());
  mockCheckout = 'canceled';
  mountPricing();
  expect(mockLogAnalytics.mock.calls.filter(([event]) => event === 'checkout_canceled')).toHaveLength(1);
});

describe('web pricing default experiment', () => {
  let storage: Map<string, string>;

  beforeEach(() => {
    act(() => renderer.unmount());
    mockLogAnalytics.mockClear();
    mockPlatform = 'web';
    storage = new Map();
    (global as any).window = {
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
      },
    };
  });

  it.each([
    [0.49, 'monthly', [true, false]],
    [0.5, 'annual', [false, true]],
  ] as const)('assigns %s to %s and reuses the assignment on remount', (random, arm, selection) => {
    const coin = jest.spyOn(Math, 'random').mockReturnValue(random);
    mountPricing();
    expect(selectionState()).toEqual(selection);
    expect(mockLogAnalytics.mock.calls).toEqual([['pricing_viewed'], ['view_pricing_page'], [`pricing_v1_${arm}_view`]]);

    act(() => renderer.unmount());
    coin.mockReturnValue(1 - random);
    mountPricing();
    expect(selectionState()).toEqual(selection);
  });

  it('exposes the primary pricing action as a button on web', () => {
    mountPricing();
    expect(button().props.accessibilityRole).toBe('button');
  });

  it('restores the selected offer after sign-in even when the experiment defaults to monthly', () => {
    jest.spyOn(Math, 'random').mockReturnValue(0.25);
    mockOffer = 'photo_check_annual';
    mountPricing();
    expect(selectionState()).toEqual([false, true]);
    expect(mockLogAnalytics).toHaveBeenCalledWith('pricing_v1_monthly_view');

    act(() => options()[0].props.onPress());
    expect(selectionState()).toEqual([true, false]);
  });

  it('keeps the monthly default outside the experiment if storage is blocked', () => {
    jest.spyOn(Math, 'random').mockReturnValue(0.75);
    jest.spyOn(window.localStorage, 'setItem').mockImplementation(() => { throw new Error('Storage blocked'); });
    mountPricing();
    expect(selectionState()).toEqual([true, false]);
    expect(mockLogAnalytics.mock.calls).toEqual([['pricing_viewed'], ['view_pricing_page']]);
  });

  it('attributes explicit choices to the original arm and checks out the selected offer', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0.75);
    mountPricing();
    expect(mockLogAnalytics).not.toHaveBeenCalledWith('pricing_v1_annual_select_yr');

    act(() => options()[0].props.onPress());
    act(() => options()[1].props.onPress());
    expect(mockLogAnalytics).toHaveBeenCalledWith('pricing_v1_annual_select_mo');
    expect(mockLogAnalytics).toHaveBeenCalledWith('pricing_v1_annual_select_yr');

    (fetch as jest.Mock)
      .mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({ error: 'Unavailable' }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({}) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ sessionId: 'test-session', url: 'https://checkout.stripe.com/c/pay/test-session' }) });

    await act(async () => { await button().props.onPress(); });
    await act(async () => { await button().props.onPress(); });
    expect(mockLogAnalytics.mock.calls.filter(([name]) => name.endsWith('_checkout_start'))).toEqual([]);
    expect(mockRedirectUrl).not.toHaveBeenCalled();

    await act(async () => { await button().props.onPress(); });
    expect(JSON.parse((fetch as jest.Mock).mock.lastCall[1].body).offerKey).toBe('photo_check_annual');
    expect(mockLogAnalytics.mock.calls.filter(([name]) => name.endsWith('_checkout_start'))).toEqual([
      ['pricing_v1_annual_checkout_start', { plan: 'photo_check_annual' }],
    ]);
    expect(mockRedirectUrl).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/test-session');
  });
});
