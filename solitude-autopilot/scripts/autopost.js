// Cloud autopost: renders the video for the current 4-hour slot and uploads it to a public URL.
// Usage: node scripts/autopost.js [--slot N] [--no-upload]
// Prints one JSON line on stdout: { slot, lang, entryId, theme, videoUrl, coverMs, title, caption, tags, ... }
// English and Swahili versions of a quote are separate posts in different slots (see scripts/post-data.js).
'use strict'

const path = require('path')
const fs = require('fs')
const { execFileSync } = require('child_process')
const { render } = require('./render-video')
const { postFor } = require('./post-data')

// Slots 0 and 1 were the launch posts (2026-12-18, early morning EAT).
// Slot 2 = 2026-12-18 08:00 EAT (05:00 UTC); then one slot every 4 hours, 4 a day: 08, 12, 16, 20 EAT.
const EPOCH_DAY_UTC = Date.UTC(2026, 11, 18)
const SLOT_OFFSET = 2
const SLOT_HOURS_EAT = [8, 12, 16, 20]

function currentSlot(now = Date.now()) {
  const eat = new Date(now + 3 * 3600 * 1000)
  const dayIndex = Math.floor((Date.UTC(eat.getUTCFullYear(), eat.getUTCMonth(), eat.getUTCDate()) - EPOCH_DAY_UTC) / 86400000)
  const hour = eat.getUTCHours() + eat.getUTCMinutes() / 60
  let k = -1
  for (let i = 0; i < SLOT_HOURS_EAT.length; i++) if (hour >= SLOT_HOURS_EAT[i] - 1) k = i
  return SLOT_OFFSET + (k < 0 ? dayIndex * 4 - 1 : dayIndex * 4 + k)
}

function upload(file) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const out = execFileSync('curl', ['-sS', '--max-time', '300', '-F', 'reqtype=fileupload', '-F', `fileToUpload=@${file}`, 'https://catbox.moe/user/api.php'], { encoding: 'utf8' }).trim()
      if (/^https:\/\/files\.catbox\.moe\/\S+\.mp4$/.test(out)) return out
      process.stderr.write(`[autopost] upload attempt ${attempt} failed: ${out.slice(0, 200)}\n`)
    } catch (e) {
      process.stderr.write(`[autopost] upload attempt ${attempt} failed: ${e.message}\n`)
    }
  }
  throw new Error('Upload failed after 3 attempts')
}

async function main() {
  const args = process.argv.slice(2)
  const slotArg = args.indexOf('--slot')
  const slot = slotArg >= 0 ? Number(args[slotArg + 1]) : currentSlot()
  if (!Number.isInteger(slot) || slot < 0) throw new Error(`No slot yet (slot=${slot}); scheduling starts 2026-12-18 08:00 EAT`)

  const post = postFor(slot)
  const outDir = path.join(__dirname, '..', 'output')
  fs.mkdirSync(outDir, { recursive: true })
  const outputPath = path.join(outDir, `slot-${slot}-${post.lang}-e${post.entryId}.mp4`)
  await render({ props: post.props, outputPath })
  const videoUrl = args.includes('--no-upload') ? null : upload(outputPath)

  process.stdout.write(JSON.stringify({
    slot,
    lang: post.lang,
    entryId: post.entryId,
    theme: post.props.theme,
    background: post.props.background,
    music: post.props.music,
    durationSec: post.durationSec,
    coverMs: post.coverMs,
    outputPath,
    videoUrl,
    title: post.title,
    caption: post.caption,
    tags: post.tags,
  }) + '\n')
}

main().catch((e) => {
  process.stderr.write('[autopost] FATAL: ' + e.message + '\n')
  process.exit(1)
})
