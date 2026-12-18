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

// Free public file hosts, tried in order. Instagram copies the video when the post container is
// created, so a short expiry is enough. Each entry: [name, curl args for the file, parse(stdout) -> direct URL].
// Free hosts come and go (catbox paused uploads in Dec 2026), hence the fallbacks.
const HOSTS = [
  ['qu.ax', (f) => ['-F', `files[]=@${f}`, '-F', 'expiry=1', 'https://qu.ax/upload.php'], (out) => {
    // Returns {"files":[{"url":"https://qu.ax/<id>"}]}; the raw file is served at /x/<id>.mp4.
    const u = JSON.parse(out).files?.[0]?.url
    const id = u && /^https:\/\/qu\.ax\/([A-Za-z0-9_-]+)(\.mp4)?$/.exec(u)
    return id ? `https://qu.ax/x/${id[1]}.mp4` : null
  }],
  ['catbox', (f) => ['-F', 'reqtype=fileupload', '-F', `fileToUpload=@${f}`, 'https://catbox.moe/user/api.php'],
    (out) => (/^https:\/\/files\.catbox\.moe\/\S+\.mp4$/.test(out) ? out : null)],
  ['litterbox', (f) => ['-F', 'reqtype=fileupload', '-F', 'time=72h', '-F', `fileToUpload=@${f}`, 'https://litterbox.catbox.moe/resources/internals/api.php'],
    (out) => (/^https:\/\/litter\.catbox\.moe\/\S+\.mp4$/.test(out) ? out : null)],
  ['tmpfiles', (f) => ['-F', `file=@${f}`, 'https://tmpfiles.org/api/v1/upload'], (out) => {
    const u = JSON.parse(out).data?.url
    return u ? u.replace(/^https?:\/\/tmpfiles\.org\//, 'https://tmpfiles.org/dl/') : null
  }],
  ['uguu', (f) => ['-F', `files[]=@${f}`, 'https://uguu.se/upload'], (out) => JSON.parse(out).files?.[0]?.url || null],
]

// Some hosts serve the raw file only to known link-preview crawlers (and to their own pages),
// so check the URL the way Meta's fetcher sees it: full download, same size, video content type.
const FETCHER_UA = 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)'

function servesFile(url, size) {
  try {
    const out = execFileSync('curl', ['-sS', '-L', '--max-time', '180', '-A', FETCHER_UA, '-o', '/dev/null',
      '-w', '%{http_code} %{size_download} %{content_type}', url], { encoding: 'utf8' }).trim()
    const [code, got, type = ''] = out.split(' ')
    return code === '200' && Number(got) === size && /^(video\/mp4|application\/octet-stream)/.test(type)
  } catch {
    return false
  }
}

function upload(file) {
  const size = fs.statSync(file).size
  for (const [name, args, parse] of HOSTS) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      let out = ''
      try {
        out = execFileSync('curl', ['-sS', '--max-time', '300', ...args(file)], { encoding: 'utf8' }).trim()
        const url = parse(out)
        if (url && servesFile(url, size)) {
          process.stderr.write(`[autopost] uploaded to ${name}: ${url}\n`)
          return url
        }
        process.stderr.write(`[autopost] ${name} attempt ${attempt}: no usable URL (${out.slice(0, 160)})\n`)
      } catch (e) {
        process.stderr.write(`[autopost] ${name} attempt ${attempt} failed: ${(e.message || '').slice(0, 160)}\n`)
      }
    }
  }
  throw new Error(`Upload failed on every host: ${HOSTS.map((h) => h[0]).join(', ')}`)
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

if (require.main === module) {
  main().catch((e) => {
    process.stderr.write('[autopost] FATAL: ' + e.message + '\n')
    process.exit(1)
  })
}

module.exports = { currentSlot, upload }
