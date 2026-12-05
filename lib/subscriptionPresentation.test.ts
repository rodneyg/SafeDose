import { getSubscriptionPresentation } from './subscriptionPresentation';
import type { SubscriptionStatus } from './subscriptionStatus';

const activeSubscription: SubscriptionStatus = {
  hasActiveSubscription: true,
  subscriptionStatus: 'active',
  plan: 'photo_check',
  customerId: 'cus_test',
  subscription: {
    id: 'sub_test',
    status: 'active',
    currentPeriodEnd: 1_800_000_000,
    cancelAtPeriodEnd: false,
    priceId: 'price_test',
  },
};

it('shows the unavailable state when subscription status has not loaded', () => {
  expect(getSubscriptionPresentation(null)).toEqual({
    status: 'Unavailable',
    plan: 'Unavailable',
    renewalLabel: null,
    action: 'Refresh',
  });
});

it.each([
  [false, 'Next Billing Date'],
  [true, 'Access Until'],
] as const)('shows the active subscription renewal label when cancelAtPeriodEnd is %s', (cancelAtPeriodEnd, renewalLabel) => {
  expect(getSubscriptionPresentation({
    ...activeSubscription,
    subscription: { ...activeSubscription.subscription!, cancelAtPeriodEnd },
  })).toEqual({
    status: 'Active',
    plan: 'Photo Scan',
    renewalLabel,
    action: 'Manage Subscription',
  });
});

it.each([
  ['the subscription is missing', null],
  ['the period end is missing', { ...activeSubscription.subscription!, currentPeriodEnd: null }],
] as const)('omits the renewal label when %s', (_description, subscription) => {
  expect(getSubscriptionPresentation({ ...activeSubscription, subscription }).renewalLabel).toBeNull();
});

it('shows billing access for an inactive customer', () => {
  expect(getSubscriptionPresentation({
    ...activeSubscription,
    hasActiveSubscription: false,
    subscriptionStatus: 'canceled',
    plan: 'free',
  })).toEqual({
    status: 'No Active Subscription',
    plan: 'Free',
    renewalLabel: null,
    action: 'View Billing',
  });
});

it('shows no subscription action when there is no customer', () => {
  expect(getSubscriptionPresentation({
    ...activeSubscription,
    hasActiveSubscription: false,
    plan: 'basic_pro',
    customerId: null,
    subscription: null,
  })).toEqual({
    status: 'No Active Subscription',
    plan: 'Basic Pro',
    renewalLabel: null,
    action: 'No Subscription Found',
  });
});
