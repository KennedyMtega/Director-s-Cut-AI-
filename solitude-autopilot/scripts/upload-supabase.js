// Renders the queued Solitude Script videos and uploads them to the public Supabase Storage
// bucket "solitude", where the Supabase poster (supabase/functions/solitude-post) takes them from.
// Resumable: videos already in the bucket are skipped.
//
// Usage: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/upload-supabase.js [fromSlot] [toSlot]
'use strict'

const fs = require('fs')
const path = require('path')
const { render } = require('./render-video')
const { postFor } = require('./post-data')

const BUCKET = 'solitude'
const BASE = process.env.SUPABASE_URL
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const AUTH = { apikey: KEY, authorization: `Bearer ${KEY}` }

// Must match video_path in the solitude_reels table.
const videoPath = (p) => `reels/slot-${String(p.slot).padStart(3, '0')}-${p.lang}-e${p.entryId}.mp4`

async function ensureBucket() {
  const res = await fetch(`${BASE}/storage/v1/bucket`, {
    method: 'POST',
    headers: { ...AUTH, 'content-type': 'application/json' },
    body: JSON.stringify({ id: BUCKET, name: BUCKET, public: true, file_size_limit: 50 * 1024 * 1024, allowed_mime_types: ['video/mp4'] }),
  })
  if (!res.ok) {
    const text = await res.text()
    if (!/already exists|duplicate/i.test(text)) throw new Error(`create bucket: HTTP ${res.status} ${text.slice(0, 200)}`)
  }
}

async function upload(name, file) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${BASE}/storage/v1/object/${BUCKET}/${name}`, {
      method: 'POST',
      headers: { ...AUTH, 'content-type': 'video/mp4', 'x-upsert': 'true', 'cache-control': 'max-age=3600' },
      body: fs.readFileSync(file),
    })
    if (res.ok) return
    const msg = `upload ${name}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`
    if (attempt >= 3) throw new Error(msg)
    console.log(`[upload] ${msg}; retrying`)
    await new Promise((r) => setTimeout(r, 5000 * attempt))
  }
}

async function main() {
  if (!BASE || !KEY) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required')
  const from = Number(process.argv[2] ?? 4)
  const to = Number(process.argv[3] ?? 151)
  await ensureBucket()
  let uploaded = 0, skipped = 0, failed = 0, bytes = 0
  for (let slot = from; slot <= to; slot++) {
    const post = postFor(slot)
    const name = videoPath(post)
    try {
      if ((await fetch(`${BASE}/storage/v1/object/public/${BUCKET}/${name}`, { method: 'HEAD' })).ok) { skipped++; continue }
      const file = path.join(__dirname, '..', 'output', path.basename(name))
      const started = Date.now()
      if (!fs.existsSync(file)) await render({ props: post.props, outputPath: file })
      await upload(name, file)
      const size = fs.statSync(file).size
      fs.unlinkSync(file)
      uploaded++
      bytes += size
      console.log(`[upload] slot ${slot} ${post.lang} ${post.props.theme} ${(size / 1e6).toFixed(1)}MB in ${Math.round((Date.now() - started) / 1000)}s (total ${(bytes / 1e6).toFixed(0)}MB)`)
    } catch (e) {
      failed++
      console.log(`[upload] slot ${slot} FAILED: ${e.message}`)
    }
  }
  console.log(`[upload] finished: ${uploaded} uploaded (${(bytes / 1e6).toFixed(0)}MB), ${skipped} already there, ${failed} failed`)
  if (failed) process.exit(1)
}

main().catch((e) => {
  console.log('[upload] FAILED: ' + e.message)
  process.exit(1)
})
