export type DoseUnit = 'mg' | 'mcg' | 'units' | 'mL';

export interface PrescribedDose {
  value: number;
  unit: DoseUnit;
}

export interface PersonalizationContext {
  ageYears?: number;
  pregnant?: boolean;
  kidneyCondition?: boolean;
  liverCondition?: boolean;
  allergies?: string[];
  medications?: string[];
}

export interface AiDoseProposal {
  value: number;
  unit: DoseUnit;
  rationale?: string;
}

export type PersonalizedDoseReview =
  | { status: 'confirmed'; dose: PrescribedDose; message: string; factors: string[] }
  | { status: 'requires_clinician_review'; dose: null; message: string; factors: string[] };

const REVIEW_MESSAGE =
  'Do not use this AI proposal. Confirm the dose with a licensed clinician or pharmacist.';

/**
 * Applies a fail-closed safety boundary to an AI-generated dose proposal.
 *
 * SafeDose may personalize the review information, but it must not let a model
 * create or alter a prescription. Only a proposal that exactly repeats a valid
 * prescribed dose can pass this boundary.
 */
export function reviewPersonalizedDoseProposal(
  prescription: PrescribedDose,
  proposal: AiDoseProposal,
  context: PersonalizationContext = {},
): PersonalizedDoseReview {
  const factors = collectReviewFactors(context);

  if (!isPositiveFiniteDose(prescription.value) || !isPositiveFiniteDose(proposal.value)) {
    return { status: 'requires_clinician_review', dose: null, message: REVIEW_MESSAGE, factors };
  }

  if (proposal.unit !== prescription.unit || proposal.value !== prescription.value) {
    return { status: 'requires_clinician_review', dose: null, message: REVIEW_MESSAGE, factors };
  }

  if (factors.length > 0) {
    return {
      status: 'requires_clinician_review',
      dose: null,
      message: 'Personal factors need clinician or pharmacist review before using this prescribed dose.',
      factors,
    };
  }

  return {
    status: 'confirmed',
    dose: { ...prescription },
    message: 'The proposal matches the prescribed dose. Verify the label before use.',
    factors,
  };
}

function isPositiveFiniteDose(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

function collectReviewFactors(context: PersonalizationContext): string[] {
  const factors: string[] = [];

  if (context.ageYears !== undefined && (!Number.isFinite(context.ageYears) || context.ageYears < 18)) {
    factors.push('age');
  }
  if (context.pregnant) factors.push('pregnancy');
  if (context.kidneyCondition) factors.push('kidney condition');
  if (context.liverCondition) factors.push('liver condition');
  if (hasListedEntry(context.allergies)) factors.push('allergies');
  if (hasListedEntry(context.medications)) factors.push('other medications');

  return factors;
}

/**
 * Saved profiles and model output can hold a bare string, a null entry or a
 * non-string value where a string list is expected. This boundary must fail
 * closed, so anything it cannot read as blank counts as a listed entry
 * instead of throwing.
 */
function hasListedEntry(list: unknown): boolean {
  if (list === undefined || list === null) return false;
  if (typeof list === 'string') return list.trim().length > 0;
  if (!Array.isArray(list)) return true;
  return list.some(value => (typeof value === 'string' ? value.trim().length > 0 : value !== null && value !== undefined));
}
