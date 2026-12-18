// Standalone render worker — runs as a child process outside Next.js/Turbopack.
// Usage: node scripts/render-video.js <base64-encoded-params>
// params: { props, outputPath }  (props = PostProps, see src/remotion/themes.tsx)
//     or the legacy { hook, body, style, watermark, background?, music?, outputPath } from the local app.
'use strict'

const path = require('path')
const fs = require('fs')

const ROOT = path.join(__dirname, '..')
const PUBLIC_DIR = path.join(ROOT, 'public')

function musicFor(style, seed) {
  const files = fs.readdirSync(path.join(PUBLIC_DIR, 'music')).filter((f) => f.startsWith(style) && f.endsWith('.mp3')).sort()
  return files.length ? files[seed % files.length] : ''
}

function legacyProps(params) {
  const seed = Number.isInteger(params.seed) ? params.seed : Math.floor(Math.random() * 1000)
  const body = String(params.body || '').split('\n').map((l) => l.trim()).filter(Boolean).join(', ')
  const text = [params.hook, body].filter(Boolean).join('. ') + '.'
  return {
    theme: 'highlighter', variant: seed, lang: 'sw', text, credit: 'Solitude Script', meta: '', secondary: '', tag: '', index: 1,
    cta: '[Hifadhi] hii kwa siku ngumu.', ctaIcon: 'save', kicker: 'Asante kwa kusoma', handle: params.watermark || '@solitude_script',
    background: '', music: params.music ?? musicFor(params.style || 'A', seed),
  }
}

let bundled = null
async function getBundle() {
  if (bundled) return bundled
  const { bundle } = require('@remotion/bundler')
  const { ensureBrowser } = require('@remotion/renderer')
  process.stderr.write('[render-worker] Ensuring browser…\n')
  await ensureBrowser()
  process.stderr.write('[render-worker] Bundling composition…\n')
  bundled = await bundle({ entryPoint: path.join(ROOT, 'src', 'remotion', 'remotion-entry.tsx'), publicDir: PUBLIC_DIR })
  return bundled
}

async function render(params) {
  const { renderMedia, selectComposition } = require('@remotion/renderer')
  const serveUrl = await getBundle()
  const inputProps = params.props ?? legacyProps(params)
  const composition = await selectComposition({ serveUrl, id: 'Post', inputProps })

  process.stderr.write(`[render-worker] Rendering ${composition.durationInFrames} frames (${(composition.durationInFrames / composition.fps).toFixed(1)} s)…\n`)
  let last = -1
  await renderMedia({
    composition,
    serveUrl,
    codec: 'h264',
    crf: Number(process.env.RENDER_CRF) || 21,
    pixelFormat: 'yuv420p',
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

module.exports = { render, getBundle, musicFor, PUBLIC_DIR }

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
