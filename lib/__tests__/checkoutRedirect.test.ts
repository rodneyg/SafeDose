import { Linking } from 'react-native';
import { checkoutHttpsUrl, openCheckoutUrl } from '../checkoutRedirect';

jest.mock('react-native', () => ({
  Linking: { openURL: jest.fn() },
  Platform: { OS: 'ios' },
}));

const openURL = Linking.openURL as jest.Mock;
beforeEach(() => jest.clearAllMocks());

it('accepts an HTTPS checkout URL and opens it on native', async () => {
  openURL.mockResolvedValue(undefined);
  expect(checkoutHttpsUrl('https://checkout.stripe.com/c/pay/session')).toBe('https://checkout.stripe.com/c/pay/session');
  await openCheckoutUrl('https://checkout.stripe.com/c/pay/session');
  expect(openURL).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/session');
});

it.each(['http://checkout.stripe.com/c/pay/session', 'javascript:alert(1)', 'https://user:pass@checkout.stripe.com/session', null])(
  'rejects unsafe checkout URL %p', value => {
    expect(() => checkoutHttpsUrl(value)).toThrow('Unable to open checkout. Please try again.');
  },
);

describe('openCheckoutUrl on web', () => {
  const assign = jest.fn();
  beforeEach(() => {
    (globalThis as { window?: unknown }).window = { location: { assign } };
  });
  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  it('assigns window.location and does not use Linking', async () => {
    await openCheckoutUrl('https://checkout.stripe.com/pay', 'web');
    expect(assign).toHaveBeenCalledWith('https://checkout.stripe.com/pay');
    expect(openURL).not.toHaveBeenCalled();
  });

  it.each(['web', 'ios', 'android'])('does not navigate for an http URL on %s', async platform => {
    await expect(openCheckoutUrl('http://evil.test', platform as 'web')).rejects.toThrow(
      'Unable to open checkout. Please try again.',
    );
    expect(assign).not.toHaveBeenCalled();
    expect(openURL).not.toHaveBeenCalled();
  });

  it.each(['', 'not a url', 42, undefined, 'https://user@checkout.stripe.com/pay'])(
    'rejects %p', value => {
      expect(() => checkoutHttpsUrl(value)).toThrow('Unable to open checkout. Please try again.');
    },
  );
});
