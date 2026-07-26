import { isAddress } from 'viem'
import {
  checkFilBalance,
  checkProviderHealth,
  checkUsdfcBalance,
  checkWarmStorageApproval,
  connect,
  createReadOnlySynapse,
  summarise,
} from '../../../core/checks.js'

// The Synapse SDK needs the Node runtime, and every response is live — never cache.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Checks run server-side and stream back one result at a time as NDJSON.
 *
 * Streaming is not decoration here: provider pings take seconds, and revealing
 * each check as it lands mirrors what the CLI does with its spinner. Waiting on
 * a single fat JSON response would make the tool feel hung.
 */
export async function POST(request) {
  let body
  try {
    body = await request.json()
  } catch {
    return badRequest('Request body must be JSON.')
  }

  const { address, network = 'calibration' } = body ?? {}

  if (typeof address !== 'string' || !isAddress(address)) {
    return badRequest('Enter a valid 0x wallet address.')
  }

  let chain
  try {
    chain = connect(network)
  } catch (err) {
    return badRequest(err.message)
  }

  const symbol = network === 'calibration' ? 'tFIL' : 'FIL'
  const usdfcSymbol = network === 'calibration' ? 'tUSDFC' : 'USDFC'

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder()
      const send = (obj) => controller.enqueue(encoder.encode(`${JSON.stringify(obj, bigints)}\n`))

      try {
        const { synapse, client } = createReadOnlySynapse({ address, chain })
        const checks = {}

        const steps = [
          ['fil', () => checkFilBalance({ client, address, symbol })],
          ['usdfc', () => checkUsdfcBalance({ synapse, symbol: usdfcSymbol })],
          ['approval', () => checkWarmStorageApproval({ synapse })],
          ['providers', () => checkProviderHealth({ synapse })],
        ]

        for (const [key, run] of steps) {
          send({ type: 'start', key })
          checks[key] = await run()
          send({ type: 'check', key, result: checks[key] })
        }

        send({ type: 'verdict', ...summarise(checks, { symbol }) })
      } catch (err) {
        send({
          type: 'error',
          message: `Could not reach the ${network} network.`,
          detail: err.shortMessage ?? err.message ?? String(err),
        })
      } finally {
        controller.close()
      }
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no',
    },
  })
}

function badRequest(message) {
  return Response.json({ type: 'error', message }, { status: 400 })
}

/** Allowances and provider ids come back from the chain as BigInt. */
function bigints(_key, value) {
  return typeof value === 'bigint' ? value.toString() : value
}
