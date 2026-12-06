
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

const KEY = 'signup_prompt_anon-1';
const lastShow = () => mockShow[mockShow.length - 1];

beforeEach(() => {
  Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  mockShow.length = 0;
  mockStateCalls = 0;
  mockEffects.length = 0;
  mockUser = { uid: 'anon-1', isAnonymous: true };
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

it.each(['null', '42', '[]', '"text"', '{not json'])('recovers from stored value %s', async (stored) => {
  mockStore[KEY] = stored;
  const hook = useSignUpPrompt();
  await hook.trackInteraction();
  expect(JSON.parse(mockStore[KEY]).interactionCount).toBe(1);
  expect(mockShow).not.toContain(true);
});

it('ignores malformed field types in stored state', async () => {
  mockStore[KEY] = JSON.stringify({ interactionCount: 'abc', hasSeenPrompt: 'yes', lastDismissedAt: 5 });
  const hook = useSignUpPrompt();
  await hook.trackInteraction();
  expect(JSON.parse(mockStore[KEY])).toEqual({ interactionCount: 1, hasSeenPrompt: false, lastDismissedAt: null });
});

it('still shows the prompt once a corrupt-then-reset count reaches four', async () => {
  mockStore[KEY] = 'null';
  const hook = useSignUpPrompt();
  for (let i = 0; i < 4; i += 1) await hook.trackInteraction();
  expect(lastShow()).toBe(true);
});
