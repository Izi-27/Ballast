/**
 * Canned check results for `--demo`.
 *
 * These exist so the two-run demo (unready wallet vs ready wallet) can be recorded
 * without depending on testnet weather or on holding a funded, approved wallet.
 * The shapes match exactly what the live checks return — the renderer cannot tell
 * the difference. Demo runs are labelled in the header so they are never mistaken
 * for real readings.
 */

const unready = {
  fil: { status: 'fail', value: '0 tFIL', detail: 'no gas — every transaction will revert' },
  usdfc: { status: 'fail', value: '0 tUSDFC', detail: 'no USDFC to fund storage' },
  approval: {
    status: 'fail',
    value: 'not approved for payment rail',
    detail: 'Warm Storage cannot create a data set for this wallet',
  },
  providers: {
    status: 'warn',
    total: 13,
    value: '1 of 13 responding',
    live: [{ id: 2n, name: 'ezpdpz-calib2', status: 200, ms: 214 }],
    down: [
      { id: 1n, name: 'pdp-explorer', reason: 'timed out after 5000ms' },
      { id: 3n, name: 'calib-sp-03', reason: 'connection refused' },
      { id: 4n, name: 'calib-sp-04', reason: 'DNS lookup failed' },
      { id: 5n, name: 'calib-sp-05', reason: 'timed out after 5000ms' },
      { id: 6n, name: 'calib-sp-06', reason: 'TLS certificate expired' },
      { id: 7n, name: 'calib-sp-07', reason: 'connection refused' },
      { id: 8n, name: 'calib-sp-08', reason: 'timed out after 5000ms' },
      { id: 9n, name: 'calib-sp-09', reason: 'DNS lookup failed' },
      { id: 10n, name: 'calib-sp-10', reason: 'timed out after 5000ms' },
      { id: 11n, name: 'calib-sp-11', reason: 'connection refused' },
      { id: 12n, name: 'calib-sp-12', reason: 'timed out after 5000ms' },
      { id: 13n, name: 'calib-sp-13', reason: 'DNS lookup failed' },
    ],
  },
}

const ready = {
  fil: { status: 'pass', value: '1.2 tFIL', detail: 'sufficient for gas' },
  usdfc: { status: 'pass', value: '50 tUSDFC', detail: '25 tUSDFC deposited to payments' },
  approval: { status: 'pass', value: 'approved', detail: 'rate 10 / lockup 1000' },
  providers: {
    status: 'pass',
    total: 3,
    value: '3 of 3 responding',
    live: [
      { id: 2n, name: 'ezpdpz-calib2', status: 200, ms: 189 },
      { id: 4n, name: 'calib-sp-04', status: 200, ms: 342 },
      { id: 7n, name: 'calib-sp-07', status: 401, ms: 268 },
    ],
    down: [],
  },
}

export const SCENARIOS = { unready, ready }

export function demoChecks(scenario) {
  const checks = SCENARIOS[scenario]
  if (!checks) {
    throw new Error(`Unknown demo scenario "${scenario}". Expected one of: ${Object.keys(SCENARIOS).join(', ')}`)
  }
  return structuredClone(checks)
}
