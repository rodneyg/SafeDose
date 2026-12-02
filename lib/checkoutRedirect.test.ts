import { Linking } from 'react-native';
import { checkoutHttpsUrl, openCheckoutUrl } from './checkoutRedirect';

const ERROR = 'Unable to open checkout. Please try again.';

describe('checkoutHttpsUrl', () => {
  it('returns a normalized https URL', () => {
    expect(checkoutHttpsUrl('https://checkout.stripe.com/c/pay/cs_test_1')).toBe(
      'https://checkout.stripe.com/c/pay/cs_test_1',
    );
  });

  it.each([
    ['undefined', undefined],
    ['null', null],
    ['a number', 42],
    ['an object', { url: 'https://x.test' }],
    ['an empty string', ''],
    ['text that is not a URL', 'not a url'],
    ['a plain http URL', 'http://checkout.stripe.com/pay'],
    ['a javascript URL', 'javascript:alert(1)'],
    ['a URL with a username', 'https://user@checkout.stripe.com/pay'],
    ['a URL with a password', 'https://user:pw@checkout.stripe.com/pay'],
  ])('rejects %s', (_label, value) => {
    expect(() => checkoutHttpsUrl(value)).toThrow(ERROR);
  });
});

describe('openCheckoutUrl', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    delete (globalThis as { window?: unknown }).window;
  });

  it('assigns the location on web', async () => {
    const assign = jest.fn();
    (globalThis as { window?: unknown }).window = { location: { assign } };
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);

    await openCheckoutUrl('https://checkout.stripe.com/pay', 'web');

    expect(assign).toHaveBeenCalledWith('https://checkout.stripe.com/pay');
    expect(open).not.toHaveBeenCalled();
  });

  it('uses Linking on native platforms', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);

    await openCheckoutUrl('https://checkout.stripe.com/pay', 'ios');

    expect(open).toHaveBeenCalledWith('https://checkout.stripe.com/pay');
  });

  it('does not navigate when the URL is unsafe', async () => {
    const assign = jest.fn();
    (globalThis as { window?: unknown }).window = { location: { assign } };
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);

    await expect(openCheckoutUrl('http://evil.test', 'web')).rejects.toThrow(ERROR);
    await expect(openCheckoutUrl('http://evil.test', 'android')).rejects.toThrow(ERROR);

    expect(assign).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });
});
