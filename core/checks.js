import { Synapse, calibration, mainnet } from '@filoz/synapse-sdk'
import { createClient, formatUnits, http, publicActions } from 'viem'
import { DEFAULT_TIMEOUT_MS, pingProvider } from './ping.js'

/**
 * Every check here is read-only. Ballast never signs, writes, approves, or moves
 * funds — it reports status and stops. That is what lets it run against any
 * public address with no private key and no risk to the caller.
 */

export const NETWORKS = { calibration, mainnet }

/** Gas floor. Below this a data-set creation will run out mid-transaction. */
const MIN_FIL_WEI = 50_000_000_000_000_000n // 0.05 FIL
/** Storage floor. Below this there is not enough USDFC to fund a meaningful deal. */
const MIN_USDFC = 1_000_000_000_000_000_000n // 1.0 USDFC

export function connect(networkName) {
  const chain = NETWORKS[networkName]
  if (!chain) {
    throw new Error(`Unknown network "${networkName}". Expected one of: ${Object.keys(NETWORKS).join(', ')}`)
  }
  return chain
}

/**
 * Build a read-only Synapse instance for an arbitrary address.
 *
 * `Synapse.create` rejects a bare address paired with an HTTP transport, because
 * a json-rpc account implies signing through a wallet. We only ever read, so we
 * assemble the viem client ourselves and use the constructor directly.
 */
export function createReadOnlySynapse({ address, chain, rpcUrl }) {
  const client = createClient({
    chain,
    transport: http(rpcUrl),
    account: address,
  }).extend(publicActions)

  return { synapse: new Synapse({ client, source: null }), client }
}

const fmt = (raw, decimals = 18, places = 4) => {
  const n = Number(formatUnits(raw, decimals))
  if (n === 0) return '0'
  if (n < 0.0001) return '<0.0001'
  return n.toFixed(places).replace(/\.?0+$/, '')
}

export async function checkFilBalance({ client, address, symbol }) {
  const wei = await client.getBalance({ address })
  const value = `${fmt(wei)} ${symbol}`

  if (wei === 0n) {
    return { status: 'fail', value, detail: 'no gas — every transaction will revert', raw: wei }
  }
  if (wei < MIN_FIL_WEI) {
    return { status: 'warn', value, detail: `below ${fmt(MIN_FIL_WEI)} ${symbol}, may not cover gas`, raw: wei }
  }
  return { status: 'pass', value, detail: 'sufficient for gas', raw: wei }
}

export async function checkUsdfcBalance({ synapse, symbol }) {
  const [wallet, deposited] = await Promise.all([
    synapse.payments.walletBalance({ token: 'USDFC' }),
    synapse.payments.balance({ token: 'USDFC' }),
  ])
  const decimals = synapse.payments.decimals()
  const value = `${fmt(wallet, decimals)} ${symbol}`
  const depositNote = `${fmt(deposited, decimals)} ${symbol} deposited to payments`

  if (wallet === 0n && deposited === 0n) {
    return { status: 'fail', value, detail: 'no USDFC to fund storage', raw: wallet, deposited }
  }
  if (wallet + deposited < MIN_USDFC) {
    return { status: 'warn', value, detail: `${depositNote} — thin for a real deal`, raw: wallet, deposited }
  }
  return { status: 'pass', value, detail: depositNote, raw: wallet, deposited }
}

/**
 * The Warm Storage payment rail: the wallet must approve Warm Storage as a payments
 * operator before it can create a data set. This is the step that silently blocks
 * an otherwise fully-funded wallet.
 */
export async function checkWarmStorageApproval({ synapse }) {
  const approval = await synapse.payments.serviceApproval()

  if (!approval.isApproved) {
    return {
      status: 'fail',
      value: 'not approved for payment rail',
      detail: 'Warm Storage cannot create a data set for this wallet',
      approval,
    }
  }

  const decimals = synapse.payments.decimals()
  return {
    status: 'pass',
    value: 'approved',
    detail: `rate ${fmt(approval.rateAllowance, decimals)} / lockup ${fmt(approval.lockupAllowance, decimals)}`,
    approval,
  }
}

/**
 * Ping every provider currently approved for the Warm Storage service.
 * All pings run concurrently — a wall of sequential 5s timeouts would make the
 * whole tool feel broken when the registry is mostly offline.
 */
export async function checkProviderHealth({ synapse, timeoutMs = DEFAULT_TIMEOUT_MS }) {
  const info = await synapse.storage.getStorageInfo()
  const providers = info.providers ?? []

  if (providers.length === 0) {
    return {
      status: 'fail',
      total: 0,
      live: [],
      down: [],
      value: 'no providers approved for Warm Storage',
    }
  }

  const results = await Promise.all(
    providers.map(async (p) => ({
      id: p.id,
      name: p.name,
      serviceURL: p.pdp?.serviceURL,
      ...(await pingProvider(p.pdp?.serviceURL, timeoutMs)),
    }))
  )

  const live = results.filter((r) => r.ok)
  const down = results.filter((r) => !r.ok)

  return {
    status: live.length === 0 ? 'fail' : down.length > 0 ? 'warn' : 'pass',
    total: providers.length,
    live,
    down,
    value: `${live.length} of ${providers.length} responding`,
  }
}

/** Collapse the individual checks into one ready/not-ready answer plus next steps. */
export function summarise(checks, { symbol }) {
  const fixes = []

  if (checks.fil.status !== 'pass') {
    fixes.push(`fund the wallet with ${symbol} — faucet.calibnet.chainsafe-fil.io`)
  }
  if (checks.usdfc.status !== 'pass') {
    fixes.push('acquire USDFC and deposit it into the Filecoin Pay contract')
  }
  if (checks.approval.status !== 'pass') {
    fixes.push('approve the Warm Storage service allowance on the payments contract')
  }
  if (checks.providers.status === 'fail') {
    fixes.push('no approved provider is reachable — wait for one to come back online')
  } else if (checks.providers.status === 'warn') {
    fixes.push(`target one of the ${checks.providers.live.length} live provider(s) explicitly`)
  }

  const blocking = [checks.fil, checks.usdfc, checks.approval, checks.providers].some(
    (c) => c.status === 'fail'
  )
  const degraded = [checks.fil, checks.usdfc].some((c) => c.status === 'warn')

  return { ready: !blocking && !degraded, fixes }
}
