import { NETWORK_RETRY_MESSAGE, NetworkRequestError, networkRequest } from './networkRequest';

const response = (status: number, retryAfter?: string) => ({
  status,
  ok: status >= 200 && status < 300,
  headers: { get: (name: string) => name.toLowerCase() === 'retry-after' ? retryAfter ?? null : null },
}) as Response;

it.each([
  ['with Retry-After', '4', 4000],
  ['without Retry-After', undefined, 0],
])('retries a GET returning 429 at most twice %s', async (_label, retryAfter, delay) => {
  const fetchImpl = jest.fn()
    .mockResolvedValueOnce(response(429, retryAfter))
    .mockResolvedValueOnce(response(429, retryAfter))
    .mockResolvedValueOnce(response(200));
  const sleep = jest.fn().mockResolvedValue(undefined);

  await expect(networkRequest('/status', {}, { fetchImpl, sleep, random: () => 0 })).resolves.toMatchObject({ status: 200 });
  expect(fetchImpl).toHaveBeenCalledTimes(3);
  expect(sleep).toHaveBeenNthCalledWith(1, delay);
  expect(sleep).toHaveBeenNthCalledWith(2, delay);
});

it('caps Retry-After plus jitter at 30 seconds', async () => {
  const fetchImpl = jest.fn().mockResolvedValueOnce(response(429, '60')).mockResolvedValueOnce(response(200));
  const sleep = jest.fn().mockResolvedValue(undefined);
  await networkRequest('/status', {}, { fetchImpl, sleep, random: () => 0.9 });
  expect(sleep).toHaveBeenCalledWith(30_000);
});

it.each([500, 503])('does not automatically retry a %i response', async status => {
  const fetchImpl = jest.fn().mockResolvedValue(response(status));
  await expect(networkRequest('/status', {}, { fetchImpl })).rejects.toEqual(new NetworkRequestError(status));
  expect(fetchImpl).toHaveBeenCalledTimes(1);
});

it('does not automatically retry an offline error', async () => {
  const fetchImpl = jest.fn().mockRejectedValue(new TypeError('Failed to fetch'));
  await expect(networkRequest('/status', {}, { fetchImpl })).rejects.toThrow(NETWORK_RETRY_MESSAGE);
  expect(fetchImpl).toHaveBeenCalledTimes(1);
});

it('preserves an AbortError without retrying the cancelled request', async () => {
  const abortError = Object.assign(new Error('The operation was aborted'), { name: 'AbortError' });
  const fetchImpl = jest.fn().mockRejectedValue(abortError);

  await expect(networkRequest('/status', {}, { fetchImpl })).rejects.toBe(abortError);
  expect(fetchImpl).toHaveBeenCalledTimes(1);
});

it('never automatically retries a non-idempotent write', async () => {
  const fetchImpl = jest.fn().mockResolvedValue(response(429, '1'));
  await expect(networkRequest('/save', { method: 'POST' }, { fetchImpl })).rejects.toThrow(NETWORK_RETRY_MESSAGE);
  expect(fetchImpl).toHaveBeenCalledTimes(1);
});
