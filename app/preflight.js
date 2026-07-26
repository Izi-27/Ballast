'use client'

import { useCallback, useLayoutEffect, useRef, useState } from 'react'

const CHECKS = [
  { key: 'fil', label: 'FIL balance' },
  { key: 'usdfc', label: 'USDFC balance' },
  { key: 'approval', label: 'Warm Storage approval' },
  { key: 'providers', label: 'Provider health' },
]

// A funded Calibration wallet that still cannot create a data set — the whole
// argument for this tool in one click. Swap or drop it freely.
const SAMPLE = '0xA12E28742418d153669c8865b6f9f6088d7ccaF6'

export default function Preflight() {
  const [address, setAddress] = useState('')
  const [network, setNetwork] = useState('calibration')
  const [phase, setPhase] = useState('idle')
  const [checks, setChecks] = useState({})
  const [running, setRunning] = useState(null)
  const [verdict, setVerdict] = useState(null)
  const [error, setError] = useState(null)
  const [waterTop, setWaterTop] = useState(null)

  const resultsRef = useRef(null)
  const rowRefs = useRef({})

  // Once the verdict lands, drop the waterline onto the first check that is not
  // passing. That row is the blocker, and it is the only thing worth looking at.
  //
  // Row heights change with viewport width, so the offset is re-measured whenever
  // the results box resizes — otherwise the waterline strands itself mid-row on
  // rotate or window drag.
  useLayoutEffect(() => {
    if (!verdict || verdict.ready) {
      setWaterTop(null)
      return
    }

    const blocker = CHECKS.find(({ key }) => checks[key] && checks[key].status !== 'pass')
    if (!blocker) return

    const measure = () => {
      const row = rowRefs.current[blocker.key]
      if (row) setWaterTop(row.offsetTop)
    }

    measure()

    const observer = new ResizeObserver(measure)
    if (resultsRef.current) observer.observe(resultsRef.current)
    return () => observer.disconnect()
  }, [verdict, checks])

  const run = useCallback(
    async (event) => {
      event?.preventDefault()
      const value = address.trim()

      if (!/^0x[a-fA-F0-9]{40}$/.test(value)) {
        setError({ message: 'Enter a valid 0x wallet address (42 characters).' })
        return
      }

      setPhase('running')
      setChecks({})
      setVerdict(null)
      setError(null)
      setWaterTop(null)
      rowRefs.current = {}

      try {
        const res = await fetch('/api/check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ address: value, network }),
        })

        if (!res.ok) {
          const payload = await res.json().catch(() => ({}))
          setError({ message: payload.message ?? 'The check could not be started.' })
          setPhase('idle')
          return
        }

        const reader = res.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''

        for (;;) {
          const { done, value: chunk } = await reader.read()
          if (done) break
          buffer += decoder.decode(chunk, { stream: true })

          const lines = buffer.split('\n')
          buffer = lines.pop() ?? ''

          for (const line of lines) {
            if (!line.trim()) continue
            handleEvent(JSON.parse(line))
          }
        }

        setRunning(null)
        setPhase('done')
      } catch (err) {
        setError({ message: 'The connection dropped mid-check.', detail: err.message })
        setPhase('idle')
        setRunning(null)
      }

      function handleEvent(event) {
        if (event.type === 'start') setRunning(event.key)
        if (event.type === 'check') setChecks((prev) => ({ ...prev, [event.key]: event.result }))
        if (event.type === 'verdict') setVerdict({ ready: event.ready, fixes: event.fixes })
        if (event.type === 'error') {
          setError({ message: event.message, detail: event.detail })
          setPhase('idle')
        }
      }
    },
    [address, network]
  )

  const busy = phase === 'running'
  const showResults = phase !== 'idle' || Object.keys(checks).length > 0

  return (
    <>
      <form className="form" onSubmit={run}>
        <div className="field">
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="0x…"
            spellCheck={false}
            autoComplete="off"
            aria-label="Wallet address"
            disabled={busy}
          />
          <button className="submit" type="submit" disabled={busy}>
            {busy ? 'Checking' : 'Run preflight'}
          </button>
        </div>

        <div className="form-row">
          <select
            value={network}
            onChange={(e) => setNetwork(e.target.value)}
            disabled={busy}
            aria-label="Network"
          >
            <option value="calibration">calibration</option>
            <option value="mainnet">mainnet</option>
          </select>
          <button type="button" className="linkish" onClick={() => setAddress(SAMPLE)} disabled={busy}>
            use a sample address
          </button>
        </div>

        {error && (
          <p className="form-error" role="alert">
            {error.message}
            {error.detail ? ` — ${error.detail}` : ''}
          </p>
        )}
      </form>

      {showResults && (
        <section className="results" ref={resultsRef} aria-live="polite">
          {waterTop !== null && (
            <div className="water settled" style={{ top: `${waterTop}px` }} aria-hidden="true" />
          )}

          {CHECKS.map(({ key, label }, i) => {
            const result = checks[key]
            const status = result ? result.status : running === key ? 'running' : 'pending'

            return (
              <article
                key={key}
                className="check"
                data-status={status}
                style={{ animationDelay: `${i * 60}ms` }}
                ref={(el) => {
                  rowRefs.current[key] = el
                }}
              >
                <div className="check-head">
                  <h2 className="check-label">{label}</h2>
                  <span className="check-value">{value(status, result)}</span>
                </div>
                {result?.detail && <p className="check-detail">{result.detail}</p>}
                {key === 'providers' && result && <ProviderList result={result} />}
              </article>
            )
          })}
        </section>
      )}

      {verdict && (
        <section className="verdict" data-ready={String(verdict.ready)}>
          <h2 className="verdict-title">
            {verdict.ready ? 'Ready to create a data set' : 'Not ready to create a data set'}
          </h2>
          {verdict.ready ? (
            <p className="verdict-note">Every prerequisite is in place. You are ready to build.</p>
          ) : (
            <ul className="fixes">
              {verdict.fixes.map((fix) => (
                <li key={fix}>
                  <span className="tag">Fix</span>
                  <span>{fix}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  )
}

function value(status, result) {
  if (status === 'pending') return '—'
  if (status === 'running') return 'checking…'
  return result.value
}

function ProviderList({ result }) {
  const rows = [
    ...(result.live ?? []).map((p) => ({ ...p, up: true })),
    ...(result.down ?? []).map((p) => ({ ...p, up: false })),
  ]
  if (rows.length === 0) return null

  return (
    <ul className="providers">
      {rows.map((p) => (
        <li key={String(p.id)}>
          <span className={`dot ${p.up ? 'up' : 'down'}`} />
          <span className="who">{p.name}</span>
          <span className="num">{p.up ? `${p.status} · ${p.ms}ms` : p.reason}</span>
        </li>
      ))}
    </ul>
  )
}
