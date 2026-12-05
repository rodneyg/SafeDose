import { getSubscriptionPresentation } from '../lib/subscriptionPresentation';
import type { SubscriptionStatus } from '../lib/subscriptionStatus';

function status(overrides: Partial<SubscriptionStatus> = {}): SubscriptionStatus {
  return {
    hasActiveSubscription: false,
    subscriptionStatus: 'none',
    plan: 'free',
    customerId: null,
    subscription: null,
    ...overrides,
  };
}

test('shows the no customer state without offering the billing portal', () => {
  expect(getSubscriptionPresentation(status())).toEqual({
    status: 'No Active Subscription',
    plan: 'Free',
    renewalLabel: null,
    action: 'No Subscription Found',
  });
});

test('shows an active plan, renewal date, and portal action', () => {
  expect(getSubscriptionPresentation(status({
    hasActiveSubscription: true,
    subscriptionStatus: 'active',
    plan: 'photo_check',
    customerId: 'cus_fixture',
    subscription: {
      id: 'sub_fixture', status: 'active', currentPeriodEnd: 1800000000,
      cancelAtPeriodEnd: false, priceId: 'price_fixture',
    },
  }))).toMatchObject({
    status: 'Active', plan: 'Photo Scan', renewalLabel: 'Next Billing Date', action: 'Manage Subscription',
  });
});

test('labels a cancelled renewal as access until the period end', () => {
  expect(getSubscriptionPresentation(status({
    hasActiveSubscription: true,
    subscriptionStatus: 'active',
    plan: 'photo_check',
    customerId: 'cus_fixture',
    subscription: {
      id: 'sub_fixture', status: 'active', currentPeriodEnd: 1800000000,
      cancelAtPeriodEnd: true, priceId: 'price_fixture',
    },
  }))).toMatchObject({
    status: 'Active', plan: 'Photo Scan', renewalLabel: 'Access Until', action: 'Manage Subscription',
  });
});

test('shows a retry action when status loading fails', () => {
  expect(getSubscriptionPresentation(null)).toEqual({
    status: 'Unavailable', plan: 'Unavailable', renewalLabel: null, action: 'Refresh',
  });
});
