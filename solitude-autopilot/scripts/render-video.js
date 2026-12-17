// Standalone render worker — runs as a child process outside Next.js/Turbopack.
// Usage: node scripts/render-video.js <base64-encoded-params>
'use strict'

const path = require('path')
const fs = require('fs')

const ROOT = path.join(__dirname, '..')
const PUBLIC_DIR = path.join(ROOT, 'public')

function musicFor(style, seed) {
  const files = fs.readdirSync(path.join(PUBLIC_DIR, 'music')).filter((f) => f.startsWith(style) && f.endsWith('.mp3')).sort()
  return files.length ? files[seed % files.length] : ''
}

async function render(params) {
  const { bundle } = require('@remotion/bundler')
  const { renderMedia, selectComposition, ensureBrowser } = require('@remotion/renderer')

  process.stderr.write('[render-worker] Ensuring browser…\n')
  await ensureBrowser()

  process.stderr.write('[render-worker] Bundling composition…\n')
  const bundleLocation = await bundle({
    entryPoint: path.join(ROOT, 'src', 'remotion', 'remotion-entry.tsx'),
    publicDir: PUBLIC_DIR,
  })

  const seed = Number.isInteger(params.seed) ? params.seed : Math.floor(Math.random() * 1000)
  const inputProps = {
    hook: params.hook,
    body: params.body,
    watermark: params.watermark,
    style: params.style,
    background: params.background ?? '',
    music: params.music ?? musicFor(params.style, seed),
  }

  const composition = await selectComposition({ serveUrl: bundleLocation, id: 'QuoteVideo', inputProps })

  process.stderr.write('[render-worker] Rendering video…\n')
  let last = -1
  await renderMedia({
    composition,
    serveUrl: bundleLocation,
    codec: 'h264',
    crf: 20,
    concurrency: Number(process.env.RENDER_CONCURRENCY) || 1,
    audioBitrate: '192k',
    outputLocation: params.outputPath,
    inputProps,
    onProgress: ({ progress }) => {
      const pct = Math.floor(progress * 10) * 10
      if (pct !== last) { last = pct; process.stderr.write(`[render-worker] Rendered ${pct}%\n`) }
    },
  })

  if (!fs.existsSync(params.outputPath)) throw new Error('Output file missing')
  return { outputPath: params.outputPath, ...inputProps }
}

module.exports = { render, musicFor, PUBLIC_DIR }

if (require.main === module) {
  const raw = process.argv[2]
  if (!raw) {
    process.stderr.write('No params argument\n')
    process.exit(1)
  }
  const params = JSON.parse(Buffer.from(raw, 'base64').toString('utf8'))
  render(params)
    .then((r) => process.stdout.write(r.outputPath + '\n'))
    .catch((e) => {
      process.stderr.write('[render-worker] FATAL: ' + e.message + '\n' + (e.stack ?? '') + '\n')
      process.exit(1)
    })
}
