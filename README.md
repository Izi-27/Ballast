# ⚓ Ballast

**A one-command preflight check that tells you — before you write a line of app code — whether your wallet, balance, and the Filecoin network are actually ready to store data on Filecoin Onchain Cloud (FOC).**

Built for the FilecoinTLDR Builder Challenge — Cycle 3 · *Build a Filecoin Tool, Adapter, or Developer Utility*

### ▸ [Try it live — ballasts.vercel.app](https://ballasts.vercel.app)

Paste any Calibration address, or click **use a sample address** for a wallet that holds
99.9999 tFIL and 200 tUSDFC and *still* cannot store data.

---

## The problem

Building on Filecoin Onchain Cloud means clearing several invisible prerequisites before anything works: enough FIL for gas, enough USDFC for storage, a Warm Storage payment-rail approval, and at least one responsive approved storage provider.

None of these are surfaced up front. Developers discover a failure partway through building, when a deal or upload silently fails — after the CLI, the encryption engine, and the tests are already written.

Ballast checks all four in one command, in about ten seconds, before you start.

Ballast ships as two surfaces over one core: a **web app** for demoing and a **CLI** for scripting and CI. Both run the same four checks from `core/`, so they cannot drift apart.

## Install

```bash
npm install
```

Requires Node 20+.

### Web app

```bash
npm run dev
```

Then open <http://localhost:3000>, paste an address, and run the preflight. Checks stream in one at a time as they resolve; the waterline settles on whatever is blocking you.

### CLI

```bash
node bin/ballast.js check --address 0xYourWallet
```

Or link it so `ballast` is on your PATH:

```bash
npm link
```

## Usage

```bash
ballast check --address 0xYourWallet --network calibration
```

```
⚓ Ballast · Filecoin Onchain Cloud preflight
──────────────────────────────────────────────────────────
address   0xA12E28742418d153669c8865b6f9f6088d7ccaF6
network   calibration
──────────────────────────────────────────────────────────
✅ FIL balance:            99.9999 tFIL  sufficient for gas
✅ USDFC balance:          200 tUSDFC  0 tUSDFC deposited to payments
❌ Warm Storage approval:  not approved for payment rail
   Warm Storage cannot create a data set for this wallet
🔍 Provider health:        checking 3 approved providers...
   ✅ 2 live and responsive
   ❌ 1 unreachable or timing out

──────────────────────────────────────────────────────────
⚠️  Result: your wallet is NOT ready to create a data set.
   Fix: approve the Warm Storage service allowance on the payments contract
```

That is a real run against a real wallet holding 99.9999 tFIL and 200 tUSDFC. It is
comprehensively funded and it still cannot create a data set, because the Warm Storage
payment rail was never approved. Balance tells you nothing about readiness — which is
the entire reason this tool exists.

### Options

| Flag | Description |
| --- | --- |
| `--address <0x...>` | Wallet to check. Required unless `--demo`. |
| `--network <name>` | `calibration` (default) or `mainnet`. |
| `--rpc <url>` | Override the RPC endpoint. |
| `--timeout <ms>` | Provider ping timeout (default `5000`). |
| `--demo [scenario]` | Render canned output: `unready` (default) or `ready`. |
| `--json` | Machine-readable output instead of a report. |
| `--verbose` | List every provider individually, with latency or failure reason. |
| `--ascii` | ASCII status markers instead of emoji. |
| `--no-color` | Disable colour. |

### Exit codes

| Code | Meaning |
| --- | --- |
| `0` | Ready to create a data set. |
| `1` | Not ready — one or more checks failed. |
| `2` | Bad usage (invalid address, unknown network or flag). |
| `3` | Could not reach the network. |

This makes Ballast usable as a CI gate: `ballast check --address $WALLET || exit 1`.

## What it checks

1. **FIL balance** — native FIL for gas. Fails at zero, warns below 0.05.
2. **USDFC balance** — wallet balance plus what is already deposited into the Filecoin Pay contract. Fails at zero, warns below 1.0 combined.
3. **Warm Storage payment-rail approval** — whether the wallet has approved Warm Storage as a payments operator. Without this, data-set creation fails no matter how well funded the wallet is. This is the check that catches the failure most people hit last.
4. **Provider health** — pings `/pdp/ping` on every provider currently approved for the Warm Storage service, concurrently, and reports which respond. Any HTTP response counts as reachable; a `401` still means the process is up.

Then one verdict line and the specific next fix.

## Read-only by design

Ballast never signs a transaction, creates a deal, approves an allowance, or moves funds. Every call is a balance read, an allowance read, a registry read, or an HTTP ping.

That is a deliberate design choice, and it has three consequences:

- It runs against **any public address** — no private key, no seed phrase, no funded wallet needed to try it.
- There is **no live write to fail or debug**, so the tool itself cannot hit the wall it exists to detect.
- It is **safe to run in CI** against a production wallet address.

The Synapse SDK actually refuses to pair a bare address with an HTTP transport, because a json-rpc account implies signing through a wallet. Ballast constructs the viem client directly and uses the `Synapse` constructor to stay in read-only territory — see `src/checks.js`.

## Demo mode

`--demo` renders the two-run contrast without depending on testnet weather or on holding a funded, approved wallet:

```bash
ballast check --demo unready   # red across the board
ballast check --demo ready     # all green
```

Demo output is clearly labelled in the header so it is never mistaken for a live reading.

## Layout

```
core/checks.js       the four read-only checks and the pass/fail thresholds
core/ping.js         provider reachability, with error classification
core/demo.js         canned fixtures for --demo

bin/ballast.js       CLI entry; settles --no-color before picocolors loads
cli/cli.js           argument parsing, orchestration, terminal rendering
cli/ui.js            colours, glyphs, alignment, spinner, width-aware wrapping

app/page.js          hero and static copy
app/preflight.js     client component: streaming, draft-mark spine, waterline
app/api/check/route.js   runs the checks server-side, streams NDJSON
app/globals.css      the whole design system
```

`core/` is runtime-agnostic and returns plain data — status, value, detail. Everything
else is a renderer. Adding a third surface would mean writing another renderer, not
another set of checks.

## Design

The visual language comes from a ship's draft mark: the load line on a hull that tells
you whether a loaded vessel is safe to sail, which is exactly what this tool reports.
Results hang off a vertical draft-mark spine, and once the verdict lands a **waterline
settles at your first blocker** — passing checks float above it, the blocker sits at the
surface. Brass on wet hull, the palette of marine instruments rather than yacht clubs.

The nautical reference stays in the visuals. The words stay plain: "Run preflight," not
"Sound the depths." A diagnostic that makes you decode it has failed at its one job.

## Notes on live data

The project brief cites 13 providers approved for Warm Storage, of which 1 responded. The registry has changed since that research: at the time of writing it returns **3** approved providers on Calibration.

How many of those 3 answer varies run to run — two consecutive checks minutes apart returned 3 of 3 and then 2 of 3. That volatility is not noise to be smoothed over; it is the condition the tool reports. Ballast tells you what is live at the moment you run it, which is the only honest answer.

The `unready` demo fixture preserves the 13-provider snapshot from the original research, for the demo contrast.

## License

MIT
