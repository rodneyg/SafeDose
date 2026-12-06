import type { DoseLog } from '../types/doseLog';

export type HalfLifeUnit = 'hours' | 'days';
export function halfLifeHours(value: number | undefined, unit: HalfLifeUnit): number | null {
  const hours = (value ?? 0) * (unit === 'days' ? 24 : 1);
  return Number.isFinite(hours) && hours > 0 ? hours : null;
}

/** Returns null when no usable half-life was entered. Only compatible mass units are combined. */
export function estimatedRemaining(logs: readonly DoseLog[], at: Date, value: number | undefined, unit: HalfLifeUnit, outputUnit: string): number | null {
  const hours = halfLifeHours(value, unit);
  if (!hours || !outputUnit.trim()) return null;
  const norm = (u: unknown) => typeof u === 'string' ? u.trim().toLowerCase() : '';
  const factor = (u: unknown) => norm(u) === 'mg' ? 1000 : norm(u) === 'mcg' ? 1 : null;
  const target = factor(outputUnit);
  let compatibleDoseFound = false;
  const estimate = logs.reduce((sum, log) => {
    const elapsed = (at.getTime() - Date.parse(log.timestamp)) / 3_600_000;
    if (!Number.isFinite(elapsed) || elapsed < 0 || !Number.isFinite(log.doseValue) || log.doseValue <= 0) return sum;
    const source = factor(log.unit);
    const amount = source !== null && target !== null ? log.doseValue * source / target :
      norm(log.unit) !== '' && norm(log.unit) === norm(outputUnit) ? log.doseValue : 0;
    if (amount > 0) compatibleDoseFound = true;
    return sum + amount * Math.pow(0.5, elapsed / hours);
  }, 0);
  return compatibleDoseFound ? estimate : null;
}
