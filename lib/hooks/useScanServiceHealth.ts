import { useEffect, useState } from 'react';
import { networkRequest } from '../networkRequest';

export const SCAN_HEALTH_TIMEOUT_MS = 5000;

export type ScanServiceHealth = 'checking' | 'available' | 'unavailable';

function getHealthUrl(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/api/health`;
  }
  return 'https://safedose.rodneygainous.com/api/health';
}

export async function checkScanServiceHealth(
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SCAN_HEALTH_TIMEOUT_MS);

  try {
    const response = await networkRequest(getHealthUrl(), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    }, { fetchImpl });
    if (!response.ok) return false;

    const body = await response.json();
    return body?.ok === true && body?.scanProviderConfigured === true;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

/** Checks whether the photo scan service is configured and reachable. */
export function useScanServiceHealth(): ScanServiceHealth {
  const [health, setHealth] = useState<ScanServiceHealth>('checking');

  useEffect(() => {
    let active = true;
    checkScanServiceHealth().then(available => {
      if (active) setHealth(available ? 'available' : 'unavailable');
    });
    return () => { active = false; };
  }, []);

  return health;
}
