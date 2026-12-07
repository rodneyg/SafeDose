import { Exact } from './exact';
import { parseInputNumber } from './inputs';
export function parseDoseInput(value: string): number {
  return parseInputNumber(value);
}

export function formatDoseNumber(value: number, digits: number): string {
  return new Exact(value).fixed(digits);
}

export function concentrationFromDose(dose: number, volume: number): number {
  return new Exact(dose).div(volume).toNumber();
}

export function formatDrawToText(log: { recommendedMarking?: string; syringeType?: 'Insulin' | 'Standard' }): string | null {
  if (!log.recommendedMarking || !log.syringeType) {
    return null;
  }
  const unit = log.syringeType === 'Insulin' ? 'units' : 'ml';
  // Saved logs can hold a malformed marking. Show nothing rather than crash the log list.
  try {
    const marking = new Exact(log.recommendedMarking);
    // A zero or negative marking is never a real draw target. Hide it instead of showing "Draw to 0.00".
    if (marking.compare(0) <= 0) {
      return null;
    }
    return `Draw to ${marking.fixed(2)} ${unit}`;
  } catch {
    return null;
  }
}

export function formatConcentration(doseValue: number, unit: string, calculatedVolume: number): string | null {
  if (unit === 'mL') {
    return null;
  }
  if (!calculatedVolume || calculatedVolume <= 0 || !Number.isFinite(calculatedVolume) || !Number.isFinite(doseValue) || doseValue <= 0) {
    return null;
  }
  const concentration = new Exact(doseValue).div(calculatedVolume);
  const concentrationUnit = unit === 'units' ? 'units/mL' : `${unit}/mL`;
  // A real but tiny concentration would round to "0". Never label a dose as zero strength.
  if (concentration.compare(new Exact('0.0005')) < 0) {
    return `<0.001 ${concentrationUnit}`;
  }
  const formattedConcentration = concentration.compare(1) < 0
    ? concentration.fixed(3).replace(/\.?0+$/, '')
    : concentration.fixed(1).replace(/\.?0+$/, '');
  return `${formattedConcentration} ${concentrationUnit}`;
}
