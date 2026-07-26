import { parseArgs } from 'node:util'
import pc from 'picocolors'
import { isAddress } from 'viem'
import {
  checkFilBalance,
  checkProviderHealth,
  checkUsdfcBalance,
  checkWarmStorageApproval,
  connect,
  createReadOnlySynapse,
  summarise,
} from '../core/checks.js'
import { demoChecks, SCENARIOS } from '../core/demo.js'
import { DEFAULT_TIMEOUT_MS } from '../core/ping.js'
import { glyph, heading, row, spinner, subRow, useAscii, verdict } from './ui.js'

const USAGE = `
${pc.bold('⚓ ballast')} — preflight check for Filecoin Onchain Cloud

${pc.bold('USAGE')}
  ballast check --address <0x...> [options]

${pc.bold('OPTIONS')}
  --address <0x...>   Wallet address to check (required unless --demo)
  --network <name>    calibration | mainnet          (default: calibration)
  --rpc <url>         Override the RPC endpoint
  --timeout <ms>      Provider ping timeout          (default: ${DEFAULT_TIMEOUT_MS})
  --demo [scenario]   Render canned output: ${Object.keys(SCENARIOS).join(' | ')}
  --json              Emit machine-readable JSON instead of a report
  --ascii             Use ASCII status markers instead of emoji
  --no-color          Disable colour
  --verbose           List every unreachable provider individually
  -h, --help          Show this help

${pc.dim('Every check is read-only. Ballast never signs, writes, or moves funds.')}
`

/**
 * parseArgs requires a value for string options, but `--demo` on its own should
 * work and mean the default scenario. Rewrite a bare `--demo` before parsing.
 */
function defaultBareDemo(argv) {
  const i = argv.indexOf('--demo')
  if (i === -1) return argv
  const next = argv[i + 1]
  if (next !== undefined && !next.startsWith('-')) return argv
  return argv.toSpliced(i, 1, '--demo=unready')
}

export async function main(rawArgv) {
  const argv = defaultBareDemo(rawArgv)
  let parsed
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        address: { type: 'string' },
        network: { type: 'string', default: 'calibration' },
        rpc: { type: 'string' },
        timeout: { type: 'string' },
        demo: { type: 'string' },
        json: { type: 'boolean', default: false },
        ascii: { type: 'boolean', default: false },
        // Handled in bin/ballast.js before picocolors loads; declared here so
        // parseArgs accepts the flag instead of rejecting it.
        'no-color': { type: 'boolean', default: false },
        verbose: { type: 'boolean', default: false },
        help: { type: 'boolean', short: 'h', default: false },
      },
    })
  } catch (err) {
    console.error(pc.red(`✖ ${err.message}`))
    console.error(pc.dim('Run `ballast --help` for usage.'))
    return 2
  }

  const { values, positionals } = parsed

  if (values.help || positionals[0] === 'help') {
    console.log(USAGE)
    return 0
  }
  if (values.ascii) useAscii()

  // `check` is the only verb, but requiring it keeps room for future ones and
  // matches the command shape in the docs.
  if (positionals.length > 0 && positionals[0] !== 'check') {
    console.error(pc.red(`✖ Unknown command "${positionals[0]}". Did you mean \`ballast check\`?`))
    return 2
  }

  const isDemo = values.demo !== undefined
  const scenario = values.demo || 'unready'

  if (!isDemo && !values.address) {
    console.error(pc.red('✖ --address is required (or use --demo to see sample output).'))
    console.error(pc.dim('Run `ballast --help` for usage.'))
    return 2
  }
  if (values.address && !isAddress(values.address)) {
    console.error(pc.red(`✖ "${values.address}" is not a valid 0x address.`))
    return 2
  }

  const timeoutMs = values.timeout ? Number(values.timeout) : DEFAULT_TIMEOUT_MS
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    console.error(pc.red(`✖ --timeout must be a positive number of milliseconds.`))
    return 2
  }

  let chain
  try {
    chain = connect(values.network)
  } catch (err) {
    console.error(pc.red(`✖ ${err.message}`))
    return 2
  }

  const symbol = values.network === 'calibration' ? 'tFIL' : 'FIL'
  const usdfcSymbol = values.network === 'calibration' ? 'tUSDFC' : 'USDFC'
  const address = values.address ?? '0xDEMO000000000000000000000000000000000000'

  let checks
  if (isDemo) {
    try {
      checks = demoChecks(scenario)
    } catch (err) {
      console.error(pc.red(`✖ ${err.message}`))
      return 2
    }
  } else {
    try {
      checks = await runLiveChecks({ address, chain, rpcUrl: values.rpc, symbol, usdfcSymbol, timeoutMs })
    } catch (err) {
      console.error(pc.red(`✖ Could not reach the ${values.network} network.`))
      console.error(pc.dim(`  ${err.shortMessage ?? err.message}`))
      console.error(pc.dim('  Try --rpc <url> with a different endpoint, or --demo for sample output.'))
      return 3
    }
  }

  const result = summarise(checks, { symbol })

  if (values.json) {
    console.log(JSON.stringify({ address, network: values.network, demo: isDemo, checks, ...result }, bigints, 2))
    return result.ready ? 0 : 1
  }

  render({ address, network: values.network, isDemo, scenario, checks, result, verbose: values.verbose })
  return result.ready ? 0 : 1
}

async function runLiveChecks({ address, chain, rpcUrl, symbol, usdfcSymbol, timeoutMs }) {
  const { synapse, client } = createReadOnlySynapse({ address, chain, rpcUrl })
  const checks = {}

  // Sequential, so the spinner narrates one thing at a time and a failure points
  // at exactly which read broke.
  checks.fil = await step(`reading ${symbol} balance`, () => checkFilBalance({ client, address, symbol }))
  checks.usdfc = await step(`reading ${usdfcSymbol} balance`, () =>
    checkUsdfcBalance({ synapse, symbol: usdfcSymbol })
  )
  checks.approval = await step('reading Warm Storage approval', () => checkWarmStorageApproval({ synapse }))
  checks.providers = await step('pinging approved providers', () => checkProviderHealth({ synapse, timeoutMs }))

  return checks
}

async function step(label, fn) {
  const spin = spinner(label)
  try {
    return await fn()
  } finally {
    spin.stop()
  }
}

function render({ address, network, isDemo, scenario, checks, result, verbose }) {
  let head = heading(address, network)
  if (isDemo) {
    head += `${pc.yellow(`${glyph('warn')} DEMO MODE — canned "${scenario}" output, not a live reading.`)}\n\n`
  }
  process.stdout.write(head)

  const lines = [
    row(checks.fil.status, 'FIL balance', checks.fil.value, checks.fil.detail),
    row(checks.usdfc.status, 'USDFC balance', checks.usdfc.value, checks.usdfc.detail),
    row(checks.approval.status, 'Warm Storage approval', checks.approval.value, checks.approval.detail),
    row('info', 'Provider health', `checking ${checks.providers.total} approved providers...`),
  ]

  const { live, down } = checks.providers
  if (live?.length) {
    lines.push(subRow('pass', `${live.length} live and responsive`))
    if (verbose) {
      for (const p of live) {
        lines.push(pc.dim(`      #${p.id} ${p.name} — HTTP ${p.status} in ${p.ms}ms`))
      }
    }
  }
  if (down?.length) {
    lines.push(subRow('fail', `${down.length} unreachable or timing out`))
    if (verbose) {
      for (const p of down) {
        lines.push(pc.dim(`      #${p.id} ${p.name} — ${p.reason}`))
      }
    }
  }
  if (!verbose && down?.length) {
    lines.push(pc.dim('      run with --verbose to see which'))
  }

  console.log(lines.join('\n'))
  console.log(verdict(result))
}

/** JSON.stringify replacer — provider ids and allowances come back as BigInt. */
function bigints(_key, value) {
  return typeof value === 'bigint' ? value.toString() : value
}
