// Provider-agnostic activation funnel events. Call sites use trackActivation();
// the sink decides where the event goes. The default sink forwards to the
// existing analytics helper. No keys, tokens or personal data live here.

export const ACTIVATION_EVENTS = {
  LANDING_VIEW: 'activation_landing_view',
  SCAN_START: 'activation_scan_start',
  SCAN_SUCCESS: 'activation_scan_success',
  MANUAL_ENTRY: 'activation_manual_entry',
  FIRST_DOSE_SAVED: 'activation_first_dose_saved',
  CHECKOUT_START: 'activation_checkout_started',
} as const;

export type ActivationEventName = (typeof ACTIVATION_EVENTS)[keyof typeof ACTIVATION_EVENTS];
export type ActivationParams = Record<string, string | number | boolean>;
export type ActivationSink = (name: ActivationEventName, params: ActivationParams) => void;

// Only these short, non-identifying keys may be attached to an event.
const ALLOWED_PARAMS = ['source', 'plan', 'method'] as const;
const MAX_STRING_LENGTH = 40;
const ONCE_PER_SESSION: ReadonlySet<ActivationEventName> = new Set([
  ACTIVATION_EVENTS.LANDING_VIEW,
  ACTIVATION_EVENTS.FIRST_DOSE_SAVED,
]);

const VALID_NAMES: ReadonlySet<string> = new Set(Object.values(ACTIVATION_EVENTS));
const seen = new Set<ActivationEventName>();

const defaultSink: ActivationSink = (name, params) => {
  // Loaded lazily so importing this module never pulls in a provider SDK.
  const { logAnalyticsEvent } = require('./analytics') as typeof import('./analytics');
  logAnalyticsEvent(name, params);
};

let sink: ActivationSink = defaultSink;

export function setActivationSink(next: ActivationSink | null): void {
  sink = next ?? defaultSink;
}

export function resetActivationSession(): void {
  seen.clear();
}

export function sanitizeActivationParams(params?: Record<string, unknown>): ActivationParams {
  const out: ActivationParams = {};
  if (!params) return out;
  for (const key of ALLOWED_PARAMS) {
    const value = params[key];
    if (typeof value === 'string') out[key] = value.slice(0, MAX_STRING_LENGTH);
    else if (typeof value === 'number' && Number.isFinite(value)) out[key] = value;
    else if (typeof value === 'boolean') out[key] = value;
  }
  return out;
}

/** Returns true when the event was sent to the sink. Never throws. */
export function trackActivation(name: ActivationEventName, params?: Record<string, unknown>): boolean {
  if (!VALID_NAMES.has(name)) return false;
  if (ONCE_PER_SESSION.has(name) && seen.has(name)) return false;
  try {
    sink(name, sanitizeActivationParams(params));
  } catch {
    return false;
  }
  seen.add(name);
  return true;
}
