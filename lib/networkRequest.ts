export const NETWORK_RETRY_MESSAGE = 'We could not connect right now. Your information is still here. Please try again.';

export class NetworkRequestError extends Error {
  constructor(public readonly status?: number) {
    super(NETWORK_RETRY_MESSAGE);
    this.name = 'NetworkRequestError';
  }
}

type RequestOptions = {
  fetchImpl?: typeof fetch;
  sleep?: (milliseconds: number) => Promise<void>;
  random?: () => number;
};

const wait = (milliseconds: number) => new Promise<void>(resolve => setTimeout(resolve, milliseconds));

function retryAfterMilliseconds(value: string | null, now = Date.now()): number {
  if (!value) return 0;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, 30_000);
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.min(Math.max(date - now, 0), 30_000) : 0;
}

/** Shared transport policy for direct HTTP calls made by the app. */
export async function networkRequest(
  input: RequestInfo | URL,
  init: RequestInit = {},
  options: RequestOptions = {},
): Promise<Response> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? wait;
  const random = options.random ?? Math.random;
  const method = (init.method ?? 'GET').toUpperCase();
  const canRetry = method === 'GET' || method === 'HEAD' || method === 'OPTIONS';

  for (let attempt = 0; ; attempt += 1) {
    let response: Response;
    try {
      response = await fetchImpl(input, init);
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') throw error;
      throw new NetworkRequestError();
    }

    if (response.status === 429 && canRetry && attempt < 2) {
      const retryAfter = retryAfterMilliseconds(response.headers?.get('Retry-After') ?? null);
      const jitter = Math.floor(random() * 250);
      await sleep(Math.min(retryAfter + jitter, 30_000));
      continue;
    }
    if (response.status === 429 || response.status >= 500) {
      throw new NetworkRequestError(response.status);
    }
    return response;
  }
}

export const __testing = { retryAfterMilliseconds };
