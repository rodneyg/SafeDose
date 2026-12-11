import { act, renderHook, waitFor } from '@testing-library/react-native';
import { checkScanServiceHealth, useScanServiceHealth } from '../useScanServiceHealth';

function healthResponse(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as Response;
}

const originalFetch = global.fetch;
afterEach(() => {
  global.fetch = originalFetch;
  jest.restoreAllMocks();
});

it('starts as checking, then reports available when the scan provider is configured', async () => {
  let release!: (value: Response) => void;
  global.fetch = jest.fn(() => new Promise<Response>(resolve => { release = resolve; })) as unknown as typeof fetch;

  const { result } = renderHook(() => useScanServiceHealth());
  expect(result.current).toBe('checking');

  await act(async () => { release(healthResponse({ ok: true, scanProviderConfigured: true })); });
  await waitFor(() => expect(result.current).toBe('available'));
});

it('reports unavailable when the provider is not configured', async () => {
  global.fetch = jest.fn(async () => healthResponse({ ok: true, scanProviderConfigured: false })) as unknown as typeof fetch;

  const { result } = renderHook(() => useScanServiceHealth());
  await waitFor(() => expect(result.current).toBe('unavailable'));
});

it('does not update state after the screen unmounts', async () => {
  let release!: (value: Response) => void;
  global.fetch = jest.fn(() => new Promise<Response>(resolve => { release = resolve; })) as unknown as typeof fetch;
  const errors = jest.spyOn(console, 'error').mockImplementation(() => undefined);

  const { result, unmount } = renderHook(() => useScanServiceHealth());
  unmount();
  await act(async () => { release(healthResponse({ ok: true, scanProviderConfigured: true })); });

  expect(result.current).toBe('checking');
  expect(errors).not.toHaveBeenCalled();
});

it('asks the health endpoint with a JSON GET request and clears its timeout', async () => {
  const clear = jest.spyOn(global, 'clearTimeout');
  const fetchImpl = jest.fn(async () => healthResponse({ ok: true, scanProviderConfigured: true }));

  await expect(checkScanServiceHealth(fetchImpl as unknown as typeof fetch)).resolves.toBe(true);

  const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toMatch(/\/api\/health$/);
  expect(init.method).toBe('GET');
  expect(init.headers).toEqual({ Accept: 'application/json' });
  expect(clear).toHaveBeenCalled();
});
