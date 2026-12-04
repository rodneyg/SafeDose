const OpenAI = require('openai');
const { createRateLimit, WINDOW_MS } = require('../lib/apiRateLimit');
const { buildScanRequest } = require('../lib/scan/request');

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const IMAGE_DATA_URL_HEADER = /^data:image\/(jpeg|jpg|png|webp|gif);base64$/i;
const BASE64_PAYLOAD = /^[A-Za-z0-9+/]*={0,2}$/;

const RATE_LIMIT_REQUESTS = 10;
const allowRequest = createRateLimit(RATE_LIMIT_REQUESTS, 'Too many scan requests. Please try again later.');

// Unknown statuses become null; never serialize arbitrary provider fields.
const PROVIDER_ERROR_STATUSES = [400, 401, 403, 404, 408, 409, 422, 429, 500, 502, 503, 504];
// OpenAI answers HTTP 429 both for transient rate limits and for exhausted
// billing or spend limits. Only the billing and spend codes below are permanent
// until someone acts on the account, so they map to a different public status.
const BILLING_QUOTA_CODES = [
  'insufficient_quota', 'credit_balance_exhausted',
  'organization_spend_limit_exceeded', 'project_spend_limit_exceeded',
  'organization_usage_limit_exceeded',
];
const PROVIDER_ERROR_CODES = [
  'invalid_api_key', 'permission_denied', 'rate_limit_exceeded', 'model_not_found',
  ...BILLING_QUOTA_CODES,
];
const PROVIDER_ERROR_TYPES = [
  'insufficient_quota', 'rate_limit_error', 'invalid_request_error',
  'authentication_error', 'permission_error', 'not_found_error',
  'server_error', 'api_error', 'tokens', 'requests',
];
const MAX_RETRY_AFTER_SECONDS = 120;

function logProviderFailure(category, status, code, type) {
  console.error(JSON.stringify({
    event: 'analyze-scan.provider_failure',
    category,
    upstream_status: PROVIDER_ERROR_STATUSES.includes(status) ? status : null,
    provider_code: PROVIDER_ERROR_CODES.includes(code) ? code : 'other',
    provider_type: PROVIDER_ERROR_TYPES.includes(type) ? type : 'other',
  }));
}

// Only a whole number of seconds is forwarded, capped so a bad upstream value
// cannot park a client for long. Dates and junk are dropped.
function upstreamRetryAfter(error) {
  const headers = error && error.headers;
  let raw;
  if (headers && typeof headers.get === 'function') raw = headers.get('retry-after');
  else if (headers && typeof headers === 'object') raw = headers['retry-after'] || headers['Retry-After'];
  if (typeof raw !== 'string' && typeof raw !== 'number') return null;
  const seconds = Number(raw);
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  return Math.min(Math.ceil(seconds), MAX_RETRY_AFTER_SECONDS);
}

function allowedOrigin(origin) {
  if (origin === undefined) return true; // Native clients do not send Origin.
  if (typeof origin !== 'string') return false;
  try {
    const url = new URL(origin);
    if (url.origin !== origin) return false;
    if (url.hostname === 'localhost') return ['http:', 'https:'].includes(url.protocol);
    return url.protocol === 'https:' && !url.port && (
      url.hostname === 'safedose.rodneygainous.com' ||
      url.hostname === 'safe-dose.vercel.app' ||
      /^safe-dose-[a-z0-9-]+-rodneygs-projects\.vercel\.app$/.test(url.hostname)
    );
  } catch {
    return false;
  }
}

function validateImage(image) {
  if (typeof image !== 'string' || !image) {
    return 'An image is required.';
  }
  const dataUrl = image.trim();
  const comma = dataUrl.indexOf(',');
  if (comma < 0 || !IMAGE_DATA_URL_HEADER.test(dataUrl.slice(0, comma))) {
    return 'Image must be a data:image URL with a supported type (jpeg, png, webp, or gif).';
  }
  const b64 = dataUrl.slice(comma + 1).replace(/\s+/g, '');
  const maxBase64Chars = Math.ceil(MAX_IMAGE_BYTES / 3) * 4;
  if (b64.length > maxBase64Chars) {
    return 'Image exceeds the 4 MB upload limit.';
  }
  if (!BASE64_PAYLOAD.test(b64)) {
    return 'Image must be a data:image URL with a supported type (jpeg, png, webp, or gif).';
  }
  const padding = (b64.match(/=+$/) || [''])[0].length;
  const bytes = Math.floor((b64.length * 3) / 4) - padding;
  if (bytes <= 0 || bytes > MAX_IMAGE_BYTES) {
    return 'Image exceeds the 4 MB upload limit.';
  }
  return null;
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  if (!allowedOrigin((req.headers || {}).origin)) {
    return res.status(403).json({ error: 'Origin is not allowed.' });
  }
  if (!allowRequest(req, res)) return;

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey || typeof apiKey !== 'string') {
    console.error('[analyze-scan] OPENAI_API_KEY is not set on the server');
    return res.status(503).json({ error: 'Vision analysis is not configured.' });
  }

  const image = req.body && req.body.image;
  const invalid = validateImage(image);
  if (invalid) {
    return res.status(400).json({ error: invalid });
  }

  try {
    const client = new OpenAI({ apiKey, timeout: 45000, maxRetries: 0 });
    const response = await client.chat.completions.create(buildScanRequest(image.trim()));
    const message = response && response.choices && response.choices[0]
      ? response.choices[0].message
      : null;
    const content = message && message.content;
    // A completed request can contain an SDK refusal instead of scan JSON.
    // Keep structured scan refusals for the client's existing safety parser.
    if ((message && message.refusal) || typeof content !== 'string' || !content.trim()) {
      return res.status(422).json({
        error: 'We could not read a syringe or vial in this photo. Enter the values manually.',
      });
    }
    return res.status(200).json({ content });
  } catch (error) {
    // Never log provider messages or error objects: they can contain credentials
    // or the submitted image. Emit only controlled categories and allowlisted fields.
    const status = error && error.status;
    const code = error && (error.code || (error.error && error.error.code));
    const type = error && (error.type || (error.error && error.error.type));
    if (status === 401 || status === 403) {
      logProviderFailure('authentication', status, code, type);
      return res.status(503).json({
        error: 'Image analysis is unavailable because service authentication failed. Please contact support.',
      });
    }
    if (status === 429) {
      if (BILLING_QUOTA_CODES.includes(code) || type === 'insufficient_quota') {
        // Not transient: retrying will not help until the account is funded.
        logProviderFailure('quota', status, code, type);
        return res.status(503).json({
          error: 'Photo scan is unavailable right now. Enter the values by hand.',
        });
      }
      logProviderFailure('rate_limit', status, code, type);
      const retryAfter = upstreamRetryAfter(error);
      if (retryAfter) res.setHeader('Retry-After', String(retryAfter));
      return res.status(429).json({
        error: 'Photo scan is busy right now. Try again in a moment, or enter the values by hand.',
      });
    }
    const timedOut = error && (
      error.name === 'APIConnectionTimeoutError' || error.name === 'AbortError' ||
      code === 'ETIMEDOUT' || status === 408 || status === 504 ||
      (typeof error.message === 'string' && /timeout|timed out/i.test(error.message))
    );
    if (timedOut) {
      logProviderFailure('timeout', status, code, type);
      return res.status(504).json({ error: 'Image analysis timed out. Please try again.' });
    }
    const invalidImageCodes = [
      'invalid_image', 'invalid_image_format', 'invalid_base64_image',
      'invalid_image_url', 'image_parse_error', 'image_too_large',
      'image_too_small', 'image_too_large_for_model', 'unsupported_image',
    ];
    if ((status === 400 || status === 422) && invalidImageCodes.includes(code)) {
      logProviderFailure('invalid_image', status, code, type);
      return res.status(400).json({
        error: 'The image could not be read. Please upload a clear JPEG, PNG, WebP, or GIF image.',
      });
    }
    logProviderFailure('other', status, code, type);
    return res.status(502).json({ error: 'Image analysis failed. Please try again.' });
  }
};

module.exports.validateImage = validateImage;
module.exports.MAX_IMAGE_BYTES = MAX_IMAGE_BYTES;

module.exports.RATE_LIMIT_REQUESTS = RATE_LIMIT_REQUESTS;
module.exports.RATE_LIMIT_WINDOW_MS = WINDOW_MS;
