import { NetworkRequestError, networkRequest } from './networkRequest';

const response = (status: number, retryAfter?: string) => ({
  status,
  ok: status >= 200 && status < 300,
  headers: { get: (name: string) => name.toLowerCase() === 'retry-after' ? retryAfter ?? null : null },
}) as Response;

it('passes an AbortError through unchanged and does not retry it', async () => {
  const abort = Object.assign(new Error('aborted'), { name: 'AbortError' });
  const fetchImpl = jest.fn().mockRejectedValue(abort);
  await expect(networkRequest('/status', {}, { fetchImpl })).rejects.toBe(abort);
  expect(fetchImpl).toHaveBeenCalledTimes(1);
});

it('throws a NetworkRequestError carrying 429 after the second retry is used up', async () => {
  const fetchImpl = jest.fn().mockResolvedValue(response(429));
  const sleep = jest.fn().mockResolvedValue(undefined);
  await expect(networkRequest('/status', {}, { fetchImpl, sleep, random: () => 0 }))
    .rejects.toEqual(new NetworkRequestError(429));
  expect(fetchImpl).toHaveBeenCalledTimes(3);
  expect(sleep).toHaveBeenCalledTimes(2);
});

it('retries HEAD requests and treats the method case-insensitively', async () => {
  const fetchImpl = jest.fn().mockResolvedValueOnce(response(429)).mockResolvedValueOnce(response(200));
  const sleep = jest.fn().mockResolvedValue(undefined);
  await expect(networkRequest('/status', { method: 'head' }, { fetchImpl, sleep, random: () => 0 }))
    .resolves.toMatchObject({ status: 200 });
  expect(fetchImpl).toHaveBeenCalledTimes(2);
});

it('waits only the jitter when Retry-After is not a usable value', async () => {
  const fetchImpl = jest.fn()
    .mockResolvedValueOnce(response(429, 'soon'))
    .mockResolvedValueOnce(response(429, '-5'))
    .mockResolvedValueOnce(response(200));
  const sleep = jest.fn().mockResolvedValue(undefined);
  await networkRequest('/status', {}, { fetchImpl, sleep, random: () => 0.4 });
  expect(sleep).toHaveBeenNthCalledWith(1, 100);
  expect(sleep).toHaveBeenNthCalledWith(2, 100);
});

it('honors an HTTP-date Retry-After and ignores one in the past', async () => {
  const future = new Date(Date.now() + 10_000).toUTCString();
  const past = new Date(Date.now() - 60_000).toUTCString();
  const fetchImpl = jest.fn()
    .mockResolvedValueOnce(response(429, future))
    .mockResolvedValueOnce(response(429, past))
    .mockResolvedValueOnce(response(200));
  const sleep = jest.fn().mockResolvedValue(undefined);
  await networkRequest('/status', {}, { fetchImpl, sleep, random: () => 0 });
  const first = sleep.mock.calls[0][0] as number;
  expect(first).toBeGreaterThan(8000);
  expect(first).toBeLessThanOrEqual(10_000);
  expect(sleep).toHaveBeenNthCalledWith(2, 0);
});

it('returns a 4xx response without throwing or retrying', async () => {
  const fetchImpl = jest.fn().mockResolvedValue(response(404));
  await expect(networkRequest('/status', {}, { fetchImpl })).resolves.toMatchObject({ status: 404 });
  expect(fetchImpl).toHaveBeenCalledTimes(1);
});
