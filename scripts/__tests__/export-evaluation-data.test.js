const {
  mockExportEvaluationData,
  convertToEvaluationFormat,
  convertToTrainingFormat,
} = require('../export-evaluation-data');

describe('export-evaluation-data helpers', () => {
  it('keeps only interactions at or above the quality threshold', () => {
    const scores = (min) =>
      mockExportEvaluationData(min).map((item) => item.evaluationMetadata.qualityScore);
    expect(scores(0.6)).toEqual([0.9, 0.85, 0.8]);
    expect(scores(0.85)).toEqual([0.9, 0.85]);
    expect(scores(0.95)).toEqual([]);
    expect(scores(0)).toHaveLength(4);
  });

  it('maps scan interactions to ai_scanning and manual entries to dose_calculation', () => {
    const converted = convertToEvaluationFormat(mockExportEvaluationData(0));
    const byIntent = Object.fromEntries(converted.map((c) => [c.metadata.user_intent, c.category]));
    expect(byIntent).toEqual({ manual_entry: 'dose_calculation', scan: 'ai_scanning' });
  });

  it('copies dose results for manual entries and the scan result for scans', () => {
    const [manual, scan] = convertToEvaluationFormat(mockExportEvaluationData(0.6));
    expect(manual.expected_output).toEqual({
      calculatedVolume: 0.25,
      recommendedMarking: '0.25 ml',
      calculationError: null,
    });
    expect(Object.keys(scan.expected_output)).toEqual(['scanResult']);
    expect(scan.expected_output.scanResult.vial.substance).toBe('Insulin');
    expect(scan.image).toBeNull();
    expect(scan.description).toBe(`User interaction: ${scan.prompt}`);
  });

  it('keeps an invalid dose as an error example with a null volume', () => {
    const invalid = convertToEvaluationFormat(mockExportEvaluationData(0)).find(
      (c) => c.expected_output.calculationError,
    );
    expect(invalid.expected_output.calculatedVolume).toBeNull();
    expect(invalid.metadata.quality_score).toBe(0.4);
  });

  it('builds user and assistant messages whose reply is the expected output as JSON', () => {
    const evaluation = convertToEvaluationFormat(mockExportEvaluationData(0.6));
    const training = convertToTrainingFormat(evaluation);
    expect(training).toHaveLength(evaluation.length);
    training.forEach((row, i) => {
      expect(row.messages.map((m) => m.role)).toEqual(['user', 'assistant']);
      expect(row.messages[0].content).toBe(evaluation[i].prompt);
      expect(JSON.parse(row.messages[1].content)).toEqual(evaluation[i].expected_output);
      expect(row.metadata).toEqual({
        id: evaluation[i].id,
        category: evaluation[i].category,
        quality_score: evaluation[i].metadata.quality_score,
        timestamp: evaluation[i].metadata.timestamp,
      });
    });
  });

  it('returns empty lists for empty input', () => {
    expect(convertToEvaluationFormat([])).toEqual([]);
    expect(convertToTrainingFormat([])).toEqual([]);
  });
});
