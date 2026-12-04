/* eslint-env jest */

const { resolveCheckoutPriceId } = require('../../lib/photoCheckStripe');

function stripeWithPrices(prices) {
  return {
    prices: {
      list: jest.fn(async ({ lookup_keys: lookupKeys }) => ({
        data: prices.filter(price => lookupKeys.includes(price.lookup_key)),
      })),
      create: jest.fn(),
    },
    products: {
      search: jest.fn(),
      list: jest.fn(),
      create: jest.fn(),
    },
  };
}

it.each([
  ['photo_check_monthly', 'safedose_photo_check_monthly', 'price_monthly'],
  ['photo_check_annual', 'safedose_photo_check_annual', 'price_annual'],
])('resolves %s only from its matching lookup key', async (offerKey, lookupKey, priceId) => {
  const stripe = stripeWithPrices([
    { id: 'price_monthly', lookup_key: 'safedose_photo_check_monthly' },
    { id: 'price_annual', lookup_key: 'safedose_photo_check_annual' },
  ]);

  await expect(resolveCheckoutPriceId(stripe, { offerKey }, { mode: 'live', env: {} }))
    .resolves.toEqual({ priceId, offerKey, created: false });
  expect(stripe.prices.list).toHaveBeenCalledWith({ lookup_keys: [lookupKey], active: true, limit: 1 });
  expect(stripe.prices.create).not.toHaveBeenCalled();
});

it.each(['photo_check_monthly', 'photo_check_annual'])('never creates a missing live price for %s', async offerKey => {
  const stripe = stripeWithPrices([]);

  await expect(resolveCheckoutPriceId(stripe, { offerKey }, { mode: 'live', env: {} }))
    .rejects.toMatchObject({ statusCode: 503 });
  expect(stripe.products.search).not.toHaveBeenCalled();
  expect(stripe.products.create).not.toHaveBeenCalled();
  expect(stripe.prices.create).not.toHaveBeenCalled();
});
