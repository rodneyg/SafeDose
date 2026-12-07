import { reviewPersonalizedDoseProposal } from '..';

describe('personalized dose proposal safety boundary', () => {
  const prescription = { value: 2.5, unit: 'mg' as const };

  it('accepts only an exact copy of a valid prescribed dose', () => {
    expect(reviewPersonalizedDoseProposal(prescription, prescription)).toEqual({
      status: 'confirmed',
      dose: prescription,
      message: 'The proposal matches the prescribed dose. Verify the label before use.',
      factors: [],
    });
  });

  it.each([
    { proposal: { value: 3, unit: 'mg' as const }, reason: 'changed amount' },
    { proposal: { value: 2.5, unit: 'mL' as const }, reason: 'changed unit' },
    { proposal: { value: Number.NaN, unit: 'mg' as const }, reason: 'non-finite amount' },
    { proposal: { value: 0, unit: 'mg' as const }, reason: 'non-positive amount' },
  ])('rejects a proposal with a $reason', ({ proposal }) => {
    expect(reviewPersonalizedDoseProposal(prescription, proposal)).toMatchObject({
      status: 'requires_clinician_review',
      dose: null,
    });
  });

  it.each([0, -1, Number.POSITIVE_INFINITY])('rejects an invalid prescribed amount: %s', value => {
    expect(reviewPersonalizedDoseProposal(
      { value, unit: 'mg' },
      { value, unit: 'mg' },
    ).status).toBe('requires_clinician_review');
  });

  it('routes personal risk factors to a clinician without returning a dose', () => {
    expect(reviewPersonalizedDoseProposal(prescription, prescription, {
      ageYears: 17,
      pregnant: true,
      kidneyCondition: true,
      liverCondition: true,
      allergies: ['penicillin', '  '],
      medications: ['warfarin'],
    })).toEqual({
      status: 'requires_clinician_review',
      dose: null,
      message: 'Personal factors need clinician or pharmacist review before using this prescribed dose.',
      factors: ['age', 'pregnancy', 'kidney condition', 'liver condition', 'allergies', 'other medications'],
    });
  });

  it('treats an invalid age as requiring review', () => {
    expect(reviewPersonalizedDoseProposal(prescription, prescription, { ageYears: Number.NaN }))
      .toMatchObject({ status: 'requires_clinician_review', factors: ['age'] });
  });

  it('returns a copy of the prescribed dose, not the same object', () => {
    const result = reviewPersonalizedDoseProposal(prescription, { ...prescription, rationale: 'matches label' });
    expect(result.status).toBe('confirmed');
    expect(result.dose).toEqual(prescription);
    expect(result.dose).not.toBe(prescription);
  });

  it.each([18, 45, 120])('does not flag an adult age of %s', ageYears => {
    expect(reviewPersonalizedDoseProposal(prescription, prescription, { ageYears }).status).toBe('confirmed');
  });

  it.each([17.9, 0, -1, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    'flags an age under 18 or non-finite age: %s',
    ageYears => {
      expect(reviewPersonalizedDoseProposal(prescription, prescription, { ageYears }))
        .toMatchObject({ status: 'requires_clinician_review', dose: null, factors: ['age'] });
    },
  );

  it('ignores empty or blank allergy and medication entries and false flags', () => {
    expect(reviewPersonalizedDoseProposal(prescription, prescription, {
      pregnant: false,
      kidneyCondition: false,
      liverCondition: false,
      allergies: [],
      medications: ['', '   '],
    }).status).toBe('confirmed');
  });

  it('keeps the do-not-use message and lists factors when the proposal also changes the dose', () => {
    expect(reviewPersonalizedDoseProposal(prescription, { value: 5, unit: 'mg' }, { pregnant: true })).toEqual({
      status: 'requires_clinician_review',
      dose: null,
      message: 'Do not use this AI proposal. Confirm the dose with a licensed clinician or pharmacist.',
      factors: ['pregnancy'],
    });
  });

  it('rejects an invalid proposal amount even when the prescription is valid', () => {
    expect(reviewPersonalizedDoseProposal(prescription, { value: Number.POSITIVE_INFINITY, unit: 'mg' }).status)
      .toBe('requires_clinician_review');
    expect(reviewPersonalizedDoseProposal(prescription, { value: -2.5, unit: 'mg' }).status)
      .toBe('requires_clinician_review');
  });
});

describe('personalized dose proposal boundary with malformed saved lists', () => {
  const prescription = { value: 2.5, unit: 'mg' as const };
  // Saved profiles and model output are untyped at runtime. Cast to reach the guard.
  const review = (context: Record<string, unknown>) =>
    reviewPersonalizedDoseProposal(prescription, prescription, context as never);

  it('does not throw on null or undefined entries and ignores them like blanks', () => {
    expect(review({ allergies: [null, undefined, ' '], medications: [null] })).toMatchObject({
      status: 'confirmed',
      factors: [],
    });
  });

  it('treats a null list as no entries', () => {
    expect(review({ allergies: null, medications: null }).status).toBe('confirmed');
  });

  it('flags a non-string entry instead of throwing', () => {
    expect(review({ allergies: [42], medications: [{ name: 'warfarin' }] })).toMatchObject({
      status: 'requires_clinician_review',
      dose: null,
      factors: ['allergies', 'other medications'],
    });
  });

  it('reads a bare string as a one item list', () => {
    expect(review({ allergies: 'penicillin', medications: '   ' })).toMatchObject({
      status: 'requires_clinician_review',
      factors: ['allergies'],
    });
  });

  it('fails closed on a list it cannot read', () => {
    expect(review({ allergies: { penicillin: true }, medications: 7 })).toMatchObject({
      status: 'requires_clinician_review',
      dose: null,
      factors: ['allergies', 'other medications'],
    });
  });
});
