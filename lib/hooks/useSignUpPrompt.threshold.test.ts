
const mockStore: Record<string, string> = {};
let mockUser: { uid: string; isAnonymous: boolean } | null = null;

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn((key: string) => Promise.resolve(mockStore[key] ?? null)),
    setItem: jest.fn((key: string, value: string) => {
      mockStore[key] = value;
      return Promise.resolve();
    }),
  },
}));
jest.mock('../analytics', () => ({
  logAnalyticsEvent: jest.fn(),
  ANALYTICS_EVENTS: {
    SIGNUP_PROMPT_SHOWN: 'signup_prompt_shown',
    SIGNUP_PROMPT_CLICKED: 'signup_prompt_clicked',
    SIGNUP_PROMPT_DISMISSED: 'signup_prompt_dismissed',
  },
}));
jest.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));

// Run the real hook body without a renderer: state setters are recorded,
// callbacks are returned as is and effects are skipped. This avoids the hook's
// per-render callback identity from re-triggering its own effects.
const mockShow: boolean[] = [];
let mockStateCalls = 0;
const mockEffects: Array<() => void> = [];
jest.mock('react', () => ({
  // First useState is shouldShowPrompt, second is isLoading.
  useState: (initial: unknown) => {
    const isShow = mockStateCalls++ % 2 === 0;
    return [initial, (v: boolean) => { if (isShow) mockShow.push(v); }];
  },
  useEffect: (fn: () => void) => { mockEffects.push(fn); },
  useCallback: (fn: unknown) => fn,
}));

import { useSignUpPrompt } from './useSignUpPrompt';

const lastShow = () => mockShow[mockShow.length - 1];

beforeEach(() => {
  Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  mockShow.length = 0;
  mockStateCalls = 0;
  mockEffects.length = 0;
  mockUser = { uid: 'anon-1', isAnonymous: true };
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

it('requests the prompt on the fourth interaction and not before', async () => {
  const hook = useSignUpPrompt();
  for (let i = 1; i <= 3; i += 1) {
    await hook.trackInteraction();
    expect(mockShow).not.toContain(true);
  }
  await hook.trackInteraction();
  expect(lastShow()).toBe(true);
  expect(mockShow.filter((v) => v === true)).toHaveLength(1);
  expect(JSON.parse(mockStore['signup_prompt_anon-1']).interactionCount).toBe(4);
});

it('does not count interactions for signed-in users', async () => {
  mockUser = { uid: 'real-1', isAnonymous: false };
  const hook = useSignUpPrompt();
  for (let i = 0; i < 5; i += 1) {
    await hook.trackInteraction();
  }
  expect(mockShow).not.toContain(true);
  expect(mockStore['signup_prompt_real-1']).toBeUndefined();
});

it.each([
  [24 * 60 * 60 * 1000 - 1, false],
  [24 * 60 * 60 * 1000, true],
])('respects the dismissal cooldown at %i ms', async (elapsed, expected) => {
  jest.useFakeTimers().setSystemTime(new Date('2026-12-02T12:00:00.000Z'));
  const dismissedAt = new Date(Date.now() - elapsed);
  mockStore['signup_prompt_anon-1'] = JSON.stringify({
    interactionCount: 4,
    hasSeenPrompt: true,
    lastDismissedAt: dismissedAt.toISOString(),
  });

  useSignUpPrompt();
  mockEffects.forEach(effect => effect());
  for (let i = 0; i < 8; i += 1) await Promise.resolve();

  expect(lastShow()).toBe(expected);
  jest.useRealTimers();
});
