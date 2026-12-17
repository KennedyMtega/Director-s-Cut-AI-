// Cloud autopost: renders the video for the current 4-hour slot and uploads it to a public URL.
// Usage: node scripts/autopost.js [--slot N] [--no-upload]
// Prints one JSON line on stdout: { slot, quoteId, videoUrl, title, caption, tags, ... }
'use strict'

const path = require('path')
const fs = require('fs')
const { execFileSync } = require('child_process')
const { render, PUBLIC_DIR } = require('./render-video')

// Slot 0 = 2026-12-17 08:00 EAT (05:00 UTC). One slot every 4 hours, 4 slots a day: 08, 12, 16, 20 EAT.
const EPOCH_UTC = Date.UTC(2026, 11, 17, 5, 0, 0)
const SLOT_HOURS_EAT = [8, 12, 16, 20]
const MUSIC_CREDIT = 'Music: Kevin MacLeod (incompetech.com) — CC BY 4.0'

function currentSlot(now = Date.now()) {
  const eat = new Date(now + 3 * 3600 * 1000)
  const dayIndex = Math.floor((Date.UTC(eat.getUTCFullYear(), eat.getUTCMonth(), eat.getUTCDate()) - Date.UTC(2026, 11, 17)) / 86400000)
  const hour = eat.getUTCHours()
  let k = -1
  for (let i = 0; i < SLOT_HOURS_EAT.length; i++) if (hour >= SLOT_HOURS_EAT[i] - 1) k = i
  if (k < 0) { return dayIndex * 4 - 1 }
  return dayIndex * 4 + k
}

function listBackgrounds() {
  const dir = path.join(PUBLIC_DIR, 'backgrounds')
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir).filter((f) => /\.(jpe?g|png|webp|gif|mp4|webm|mov)$/i.test(f)).sort()
}

function upload(file) {
  const out = execFileSync('curl', ['-sS', '--max-time', '300', '-F', 'reqtype=fileupload', '-F', `fileToUpload=@${file}`, 'https://catbox.moe/user/api.php'], { encoding: 'utf8' }).trim()
  if (!/^https:\/\/files\.catbox\.moe\/\S+\.mp4$/.test(out)) throw new Error('Upload failed: ' + out.slice(0, 200))
  return out
}

async function main() {
  const args = process.argv.slice(2)
  const slotArg = args.indexOf('--slot')
  const slot = slotArg >= 0 ? Number(args[slotArg + 1]) : currentSlot()
  if (!Number.isInteger(slot) || slot < 0) throw new Error(`No slot yet (slot=${slot}); first slot is 2026-12-17 08:00 EAT`)

  const quotes = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'quotes.json'), 'utf8'))
  const q = quotes[slot % quotes.length]
  const backgrounds = listBackgrounds()
  const background = backgrounds.length ? backgrounds[slot % backgrounds.length] : ''

  const outDir = path.join(__dirname, '..', 'output')
  fs.mkdirSync(outDir, { recursive: true })
  const outputPath = path.join(outDir, `slot-${slot}-q${q.id}.mp4`)

  const r = await render({
    hook: q.hook,
    body: q.body,
    watermark: '@solitude_script',
    style: q.style,
    background,
    seed: Math.floor(slot / quotes.length) + q.id,
    outputPath,
  })

  const hashtags = (q.caption.match(/#\w+/g) || []).slice(0, 10)
  const captionText = q.caption.replace(/\s*#\w+/g, '').trim()
  const caption = `${q.hook}\n\n${q.body.split('\n').join(' ')}\n\n${captionText}\n\n💬 ${q.cta}\n\n${MUSIC_CREDIT}\n\n${hashtags.join(' ')}`
  const title = `${q.hook} #shorts`.slice(0, 100)
  const tags = hashtags.map((h) => h.slice(1)).concat(['shorts', 'swahili', 'quotes', 'motivation'])

  const videoUrl = args.includes('--no-upload') ? null : upload(outputPath)

  process.stdout.write(JSON.stringify({ slot, quoteId: q.id, style: q.style, background: r.background, music: r.music, outputPath, videoUrl, title, caption, tags }) + '\n')
}

main().catch((e) => {
  process.stderr.write('[autopost] FATAL: ' + e.message + '\n')
  process.exit(1)
})
