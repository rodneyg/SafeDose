import {
  ACTIVATION_EVENTS,
  resetActivationSession,
  sanitizeActivationParams,
  setActivationSink,
  trackActivation,
} from './activationEvents';

describe('activation events', () => {
  const sink = jest.fn();

  beforeEach(() => {
    sink.mockReset();
    resetActivationSession();
    setActivationSink(sink);
  });

  afterAll(() => setActivationSink(null));

  it('sends each funnel event to the sink with its name', () => {
    for (const name of Object.values(ACTIVATION_EVENTS)) {
      expect(trackActivation(name)).toBe(true);
    }
    expect(sink.mock.calls.map(c => c[0])).toEqual(Object.values(ACTIVATION_EVENTS));
  });

  it('sends landing view and first dose saved once per session', () => {
    expect(trackActivation(ACTIVATION_EVENTS.LANDING_VIEW)).toBe(true);
    expect(trackActivation(ACTIVATION_EVENTS.LANDING_VIEW)).toBe(false);
    expect(trackActivation(ACTIVATION_EVENTS.FIRST_DOSE_SAVED)).toBe(true);
    expect(trackActivation(ACTIVATION_EVENTS.FIRST_DOSE_SAVED)).toBe(false);
    expect(sink).toHaveBeenCalledTimes(2);
  });

  it('allows repeats of scan, manual entry and checkout events', () => {
    trackActivation(ACTIVATION_EVENTS.SCAN_START);
    trackActivation(ACTIVATION_EVENTS.SCAN_START);
    expect(sink).toHaveBeenCalledTimes(2);
  });

  it('rejects unknown event names', () => {
    expect(trackActivation('made_up' as never)).toBe(false);
    expect(sink).not.toHaveBeenCalled();
  });

  it('drops params that are not on the allowlist or not primitives', () => {
    expect(
      sanitizeActivationParams({
        source: 'teaser',
        plan: 'monthly',
        email: 'a@b.com',
        uid: 'abc123',
        method: { nested: true },
        apiKey: 'secret',
      }),
    ).toEqual({ source: 'teaser', plan: 'monthly' });
  });

  it('truncates long strings and ignores non-finite numbers', () => {
    expect(sanitizeActivationParams({ source: 'x'.repeat(100), plan: NaN })).toEqual({ source: 'x'.repeat(40) });
  });

  it('does not throw or mark the event seen when the sink fails', () => {
    sink.mockImplementationOnce(() => { throw new Error('provider down'); });
    expect(trackActivation(ACTIVATION_EVENTS.LANDING_VIEW)).toBe(false);
    expect(trackActivation(ACTIVATION_EVENTS.LANDING_VIEW)).toBe(true);
  });
});
