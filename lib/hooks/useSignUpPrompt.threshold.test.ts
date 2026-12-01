import { act, renderHook, waitFor } from '@testing-library/react-native';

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

import { useSignUpPrompt } from './useSignUpPrompt';

beforeEach(() => {
  Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  mockUser = { uid: 'anon-1', isAnonymous: true };
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

it('requests the prompt on the fourth interaction and not before', async () => {
  const { result } = renderHook(() => useSignUpPrompt());
  await waitFor(() => expect(result.current.isLoading).toBe(false));

  for (let i = 1; i <= 3; i += 1) {
    await act(async () => {
      await result.current.trackInteraction();
    });
    expect(result.current.shouldShowPrompt).toBe(false);
  }

  await act(async () => {
    await result.current.trackInteraction();
  });
  expect(result.current.shouldShowPrompt).toBe(true);
  expect(JSON.parse(mockStore['signup_prompt_anon-1']).interactionCount).toBe(4);
});

it('does not count interactions for signed-in users', async () => {
  mockUser = { uid: 'real-1', isAnonymous: false };
  const { result } = renderHook(() => useSignUpPrompt());
  await waitFor(() => expect(result.current.isLoading).toBe(false));

  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await result.current.trackInteraction();
    });
  }
  expect(result.current.shouldShowPrompt).toBe(false);
  expect(mockStore['signup_prompt_real-1']).toBeUndefined();
});
