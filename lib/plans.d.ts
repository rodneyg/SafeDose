export type PlanId =
  | 'free'
  | 'photo_check'
  | 'photo-check'
  | 'plus'
  | 'pro'
  | 'starter'
  | 'basic_pro'
  | 'basic-pro'
  | 'full_pro'
  | 'full-pro';

export type PaidPlanId = Exclude<PlanId, 'free'>;

export interface PlanEnvironment {
  STRIPE_PHOTO_CHECK_MONTHLY_PRICE_ID?: string;
  STRIPE_PHOTO_CHECK_ANNUAL_PRICE_ID?: string;
  STRIPE_TEST_PRICE_ID?: string;
  STRIPE_LIVE_PRICE_ID?: string;
}

export interface PhotoCheckOffer {
  offerKey: 'photo_check_monthly' | 'photo_check_annual';
  lookupKey: string;
  envVar:
    | 'STRIPE_PHOTO_CHECK_MONTHLY_PRICE_ID'
    | 'STRIPE_PHOTO_CHECK_ANNUAL_PRICE_ID';
  unitAmount: number;
  interval: 'month' | 'year';
  nickname: string;
}

export const FREE_SCAN_LIMIT: number;
export const UNLIMITED_SCANS: number;
export const PHOTO_CHECK_MONTHLY_CENTS: number;
export const PHOTO_CHECK_ANNUAL_CENTS: number;
export const PHOTO_CHECK_MONTHLY_AMOUNT: number;
export const PHOTO_CHECK_ANNUAL_AMOUNT: number;
export const PHOTO_CHECK_ANNUAL_SAVINGS_PERCENT: number;
export const PHOTO_CHECK_MONTHLY_LOOKUP: string;
export const PHOTO_CHECK_ANNUAL_LOOKUP: string;
export const PHOTO_CHECK_PRODUCT_NAME: string;
export const PAID_PLAN_IDS: Set<string>;
export const LEGACY_PRICE_TO_PLAN: Readonly<Record<string, PlanId>>;
export const FALLBACK_TEST_PRICE_ID: string;
export const PHOTO_CHECK_OFFERS: Readonly<{
  photo_check_monthly: PhotoCheckOffer;
  photo_check_annual: PhotoCheckOffer;
}>;

export function isPaidPlan(plan: unknown): plan is PaidPlanId;
export function getLimitForPlan(plan: unknown, isAnonymous?: boolean): number;
export function hasScanCapacity(scansUsed: unknown, limit: number): boolean;
export function mapPriceIdToPlan(
  priceId?: string | null,
  env?: PlanEnvironment,
  lookupKey?: string | null,
): PlanId;
export function isAllowedCheckoutPriceId(
  priceId?: string | null,
  env?: PlanEnvironment,
): boolean;
export function formatPlanDisplayName(plan?: string | null): string;
