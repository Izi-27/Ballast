#!/usr/bin/env node

// picocolors decides whether to emit ANSI at import time, so --no-color has to be
// honoured before anything pulls it in. Hence the env poke and the dynamic import.
if (process.argv.includes('--no-color')) {
  process.env.NO_COLOR = '1'
}

const { main } = await import('../cli/cli.js')

main(process.argv.slice(2))
  .then((code) => {
    process.exitCode = code
  })
  .catch((err) => {
    console.error(`✖ Unexpected error: ${err.stack ?? err.message}`)
    process.exitCode = 3
  })
