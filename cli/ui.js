import pc from 'picocolors'

const LABEL_WIDTH = 24

/** Status glyphs. Kept together so `--ascii` can swap the whole set. */
const GLYPHS = {
  unicode: { pass: '✅', fail: '❌', warn: '⚠️ ', info: '🔍', anchor: '⚓' },
  ascii: { pass: '[ok]', fail: '[!!]', warn: '[??]', info: '[..]', anchor: '::' },
}

let glyphs = GLYPHS.unicode

export function useAscii() {
  glyphs = GLYPHS.ascii
}

/** Read a status glyph from outside this module, honouring --ascii. */
export function glyph(name) {
  return glyphs[name]
}

const paint = {
  pass: pc.green,
  fail: pc.red,
  warn: pc.yellow,
  info: pc.cyan,
}

/**
 * A single aligned check row: `<glyph> <label padded> <value>  <detail>`.
 *
 * The detail drops to its own indented line when the combined row would exceed
 * the terminal width — a hard wrap mid-word reads as a broken tool, which is a
 * bad look for something whose whole job is to be legible at a glance.
 */
export function row(status, label, value, detail) {
  const colour = paint[status] ?? ((s) => s)
  const padded = `${label}:`.padEnd(LABEL_WIDTH)
  const head = `${glyphs[status]} ${colour(padded)}`
  const out = `${head}${value}`
  if (!detail) return out

  // Measured on the uncoloured text; emoji glyphs render two columns wide, so
  // allow a little slack rather than pretending they are one.
  const used = glyphs[status].length + 2 + padded.length + String(value).length
  if (used + detail.length + 2 <= termWidth()) {
    return `${out}${pc.dim(`  ${detail}`)}`
  }
  return `${out}\n${pc.dim(`   ${detail}`)}`
}

function termWidth() {
  const cols = process.stdout.columns
  return Number.isFinite(cols) && cols > 20 ? cols : 80
}

/** An indented sub-line under a check row. */
export function subRow(status, text) {
  const colour = paint[status] ?? ((s) => s)
  return `   ${glyphs[status]} ${colour(text)}`
}

export function heading(address, network) {
  const bar = pc.dim('─'.repeat(58))
  return [
    '',
    `${pc.bold(pc.cyan(`${glyphs.anchor} Ballast`))} ${pc.dim('· Filecoin Onchain Cloud preflight')}`,
    bar,
    `${pc.dim('address'.padEnd(10))}${address}`,
    `${pc.dim('network'.padEnd(10))}${network}`,
    bar,
    '',
  ].join('\n')
}

/** The closing verdict block: one ready/not-ready line plus the next fix. */
export function verdict({ ready, fixes }) {
  const lines = ['', pc.dim('─'.repeat(58))]
  if (ready) {
    lines.push(`${glyphs.pass} ${pc.bold(pc.green('Result: your wallet is READY to create a data set.'))}`)
    lines.push(pc.dim('   You are ready to build.'))
  } else {
    lines.push(`${glyphs.warn} ${pc.bold(pc.yellow('Result: your wallet is NOT ready to create a data set.'))}`)
    for (const fix of fixes) {
      lines.push(`${pc.dim('   Fix:')} ${fix}`)
    }
  }
  lines.push('')
  return lines.join('\n')
}

/**
 * Braille spinner on stderr, so piping stdout to a file stays clean.
 * A no-op when stderr is not a TTY (CI, pipes) — the frames would just be noise.
 */
export function spinner(text) {
  if (!process.stderr.isTTY) return { stop: () => {} }
  const frames = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏']
  let i = 0
  const timer = setInterval(() => {
    process.stderr.write(`\r${pc.cyan(frames[i++ % frames.length])} ${pc.dim(text)}`)
  }, 80)
  return {
    stop() {
      clearInterval(timer)
      process.stderr.write(`\r${' '.repeat(text.length + 4)}\r`)
    },
  }
}
