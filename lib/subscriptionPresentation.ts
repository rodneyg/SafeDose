import { formatPlanDisplayName } from './plans';
import type { SubscriptionStatus } from './subscriptionStatus';

export function getSubscriptionPresentation(subscriptionStatus: SubscriptionStatus | null) {
  if (!subscriptionStatus) {
    return { status: 'Unavailable', plan: 'Unavailable', renewalLabel: null, action: 'Refresh' };
  }

  const subscription = subscriptionStatus.subscription;
  return {
    status: subscriptionStatus.hasActiveSubscription ? 'Active' : 'No Active Subscription',
    plan: formatPlanDisplayName(subscriptionStatus.plan),
    renewalLabel: subscriptionStatus.hasActiveSubscription && subscription?.currentPeriodEnd != null
      ? (subscription.cancelAtPeriodEnd ? 'Access Until' : 'Next Billing Date')
      : null,
    action: subscriptionStatus.customerId
      ? (subscriptionStatus.hasActiveSubscription ? 'Manage Subscription' : 'View Billing')
      : 'No Subscription Found',
  };
}
