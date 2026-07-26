import Preflight from './preflight.js'

export default function Home() {
  return (
    <main className="shell">
      <header className="rail">
        <div className="wordmark">
          <span className="wordmark-mark" aria-hidden="true">
            ⚓
          </span>
          Ballast
        </div>
        <div className="rail-meta">
          <span className="rail-dot" aria-hidden="true" />
          read-only · never signs
        </div>
      </header>

      <section className="hero">
        <p className="eyebrow">Preflight for Filecoin Onchain Cloud</p>
        <h1 className="headline">
          Find out now
          <em>not at deploy</em>
        </h1>
        <p className="lede">
          Four read-only checks against a live wallet: gas, storage funds, the Warm Storage payment
          rail, and whether any approved provider is actually answering.{' '}
          <strong>A funded wallet is not a ready wallet.</strong>
        </p>

        <Preflight />
      </section>

      <section className="notes">
        <div className="note">
          <h3>Nothing is signed</h3>
          <p>
            Every call is a balance read, an allowance read, a registry read, or an HTTP ping. Ballast
            never creates a deal, approves an allowance, or moves funds — so it runs against any public
            address, with no private key.
          </p>
        </div>
        <div className="note">
          <h3>The rail is the trap</h3>
          <p>
            Warm Storage needs an approved payment rail before it can create a data set. Balances tell
            you nothing about it, which is why the failure usually surfaces after the app is built.
          </p>
        </div>
        <div className="note">
          <h3>Also a CLI</h3>
          <p>
            The same checks run in a terminal and exit non-zero when a wallet is not ready, so it works
            as a CI gate. <code>ballast check --address 0x…</code>
          </p>
        </div>
      </section>
    </main>
  )
}
