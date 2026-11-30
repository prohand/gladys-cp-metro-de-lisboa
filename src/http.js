// -----------------------------------------------------------------------------
// Minimal JSON client shared by the Metro and CP drivers.
//
// Node 22+ ships `fetch`: no dependency needed. The tests replace
// `globalThis.fetch` with a mock, so no test ever reaches the network.
// -----------------------------------------------------------------------------

// An honest, identifiable client: the operators can tell who calls them.
export const USER_AGENT =
  'gladys-cp-metro-de-lisboa (+https://github.com/prohand/gladys-cp-metro-de-lisboa)';

const DEFAULT_TIMEOUT_MS = 10_000;

/**
 * Error of a third-party service, carrying the HTTP status when there is one.
 */
export class ServiceError extends Error {
  constructor(service, message, status) {
    super(`${service}: ${message}`);
    this.name = 'ServiceError';
    this.service = service;
    this.status = status;
  }
}

/**
 * GET a URL and parse its body as JSON (some endpoints answer JSON with a
 * `text/html` content type, so the content type is not trusted).
 * @param {string} service name used in the error messages
 * @param {string} url
 */
export async function getJson(service, url, { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  let response;
  try {
    response = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    throw new ServiceError(service, `unreachable (${err.message})`);
  }
  if (!response.ok) {
    throw new ServiceError(service, `HTTP ${response.status}`, response.status);
  }
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new ServiceError(service, 'invalid JSON answer', response.status);
  }
}
