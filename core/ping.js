/**
 * Provider reachability check.
 *
 * Hits the same `/pdp/ping` path the Synapse SDK itself uses, but with our own
 * timeout and no retry — we want to report what the provider is doing right now,
 * not paper over it. Any HTTP response at all counts as "reachable": a 401/403
 * means the process is up and answering, which is the thing being tested here.
 */

export const DEFAULT_TIMEOUT_MS = 5000

/** @returns {Promise<{ok: boolean, status?: number, reason?: string, ms: number}>} */
export async function pingProvider(serviceURL, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const started = Date.now()

  if (!serviceURL) {
    return { ok: false, reason: 'no service URL registered', ms: 0 }
  }

  let url
  try {
    url = new URL('pdp/ping', serviceURL.endsWith('/') ? serviceURL : `${serviceURL}/`)
  } catch {
    return { ok: false, reason: `malformed service URL (${serviceURL})`, ms: 0 }
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const res = await fetch(url, { method: 'GET', signal: controller.signal })
    return { ok: true, status: res.status, ms: Date.now() - started }
  } catch (err) {
    return {
      ok: false,
      reason: err.name === 'AbortError' ? `timed out after ${timeoutMs}ms` : describe(err),
      ms: Date.now() - started,
    }
  } finally {
    clearTimeout(timer)
  }
}

function describe(err) {
  const code = err.cause?.code ?? err.code
  switch (code) {
    case 'ENOTFOUND':
    case 'EAI_AGAIN':
      return 'DNS lookup failed'
    case 'ECONNREFUSED':
      return 'connection refused'
    case 'ECONNRESET':
      return 'connection reset'
    case 'CERT_HAS_EXPIRED':
      return 'TLS certificate expired'
    case 'UNABLE_TO_VERIFY_LEAF_SIGNATURE':
    case 'DEPTH_ZERO_SELF_SIGNED_CERT':
      return 'TLS certificate not trusted'
    default:
      return code ?? err.message ?? 'unreachable'
  }
}
