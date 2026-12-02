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
});
