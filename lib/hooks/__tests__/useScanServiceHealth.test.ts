import { checkScanServiceHealth, SCAN_HEALTH_TIMEOUT_MS } from '../useScanServiceHealth';

function response(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

it('reports the scan service available only when health and provider configuration pass', async () => {
  const fetchImpl = jest.fn(async () => response(200, { ok: true, scanProviderConfigured: true }));
  await expect(checkScanServiceHealth(fetchImpl as typeof fetch)).resolves.toBe(true);
});

it.each([
  ['health 5xx', async () => response(503, { ok: false })],
  ['provider unavailable', async () => response(200, { ok: true, scanProviderConfigured: false })],
  ['invalid response', async () => response(200, { ok: true })],
  ['network error', async () => { throw new Error('offline'); }],
] as const)('reports unavailable for %s', async (_name, implementation) => {
  await expect(checkScanServiceHealth(jest.fn(implementation) as typeof fetch)).resolves.toBe(false);
});

it('reports unavailable when the health check times out', async () => {
  jest.useFakeTimers();
  const fetchImpl = jest.fn((_url, init) => new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
  })) as unknown as typeof fetch;

  try {
    const result = checkScanServiceHealth(fetchImpl);
    await jest.advanceTimersByTimeAsync(SCAN_HEALTH_TIMEOUT_MS);
    await expect(result).resolves.toBe(false);
  } finally {
    jest.useRealTimers();
  }
});
