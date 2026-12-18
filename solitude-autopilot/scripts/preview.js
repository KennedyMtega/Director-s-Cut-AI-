// Contact sheets for visual QA: one PNG per slot with 4 key moments (reveal · full quote · focus · closing card).
// Usage: node scripts/preview.js --slots 0,1,2 [--theme poster] [--out output/preview]
'use strict'

const path = require('path')
const fs = require('fs')
const { execFileSync } = require('child_process')
const { getBundle } = require('./render-video')
const { postFor, buildPlan } = require('./post-data')

function arg(name, def) {
  const i = process.argv.indexOf(name)
  return i >= 0 ? process.argv[i + 1] : def
}

async function main() {
  const { renderStill, selectComposition } = require('@remotion/renderer')
  const slots = arg('--slots', '0').split(',').map(Number)
  const theme = arg('--theme')
  const out = path.resolve(arg('--out', path.join(__dirname, '..', 'output', 'preview')))
  fs.mkdirSync(out, { recursive: true })
  const serveUrl = await getBundle()
  for (const slot of slots) {
    const props = { ...postFor(slot).props, ...(theme ? { theme } : {}) }
    const plan = buildPlan(props)
    const composition = await selectComposition({ serveUrl, id: 'Post', inputProps: props })
    const n = plan.lands.length
    const frames = [
      plan.lands[Math.floor(n / 2)] + 2,
      plan.tSecondary + 40,
      plan.focus.length ? plan.focus[0][0] + 50 : plan.tSecondary + 90,
      plan.A + plan.card.tHandle + 30,
    ]
    const files = []
    for (const [k, frame] of frames.entries()) {
      const f = path.join(out, `s${slot}-${k}.png`)
      await renderStill({ composition, serveUrl, output: f, frame, inputProps: props, scale: 0.4 })
      files.push(f)
    }
    const sheet = path.join(out, `slot-${slot}-${props.theme}.png`)
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...files.flatMap((f) => ['-i', f]), '-filter_complex', `hstack=inputs=${files.length}`, sheet])
    files.forEach((f) => fs.unlinkSync(f))
    process.stdout.write(`${sheet}  (${props.lang}, ${(composition.durationInFrames / 30).toFixed(1)} s)\n`)
  }
}

main().catch((e) => {
  process.stderr.write('[preview] FATAL: ' + e.message + '\n' + (e.stack || '') + '\n')
  process.exit(1)
})
