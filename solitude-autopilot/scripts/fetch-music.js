// Gives every library entry its own Kevin MacLeod track (incompetech.com, CC BY 4.0), so no two Reels
// in the same language share music (the English and Swahili versions of one quote share a track).
// Each pick is trimmed to a 64 s clip with a fade-out and levelled to -16 LUFS like the first set.
// Writes data/music.json; the clips go to public/music/k-*.mp3, which are not committed: run this
// once on a new machine before rendering.   Usage: NODE_USE_ENV_PROXY=1 node scripts/fetch-music.js
'use strict'

const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFileSync } = require('child_process')

const ROOT = path.join(__dirname, '..')
const LIBRARY = require('../data/library.json')
const UNIQUE = require('../data/unique.json')
const OUT = path.join(ROOT, 'public', 'music')
const MAP = path.join(ROOT, 'data', 'music.json')
const BASE = 'https://incompetech.com/music/royalty-free'
// Already used by earlier posts and the voice Reels (public/music/A1–E3).
const USED = ['Heartbreaking', 'Bittersweet', 'At Rest', 'Dark Times', 'Lightless Dawn', 'Sad Trio', 'Wounded', 'Peaceful Desolation', 'Inspired', 'Despair and Triumph', 'Lasting Hope', 'Clean Soul', 'Floating Cities', 'Dreamer']
const BAD = /Grooving|Bouncy|Driving|Intense|Eerie|Unnerving|Humorous|Epic|Action|Suspenseful|Aggressive|Ren Faire|Medieval/
const MOODS = { A: /Somber|Calming/, B: /Dark|Mysterious/, C: /Somber|Relaxed/, D: /Uplifting|Bright/, E: /Calming|Relaxed|Mystical/ }
// Needs a full ffmpeg (silenceremove, afade): Remotion's bundled one leaves those filters out.
const FFMPEG = process.env.FFMPEG || '/usr/bin/ffmpeg'
const FF = path.dirname(FFMPEG)

// Titles that read wrong in a caption (seasonal, comic, horror) and second versions of one piece.
const OFF = /goblin|ghost|christmas|merry|bridal|wedding|brady|amazing grace|scp|march|riley|\brap\b|zombie|monster|horror|spook|creep|pirate|evil|devil|demon|blood|death|kill|hell|witch|vampire|alien|robot|ninja|crypt|grave|skull|halloween|santa|jingle|angels we|carol|noel|silent night|deck the|holy|hark|sleigh|reindeer|xmas|easter|birthday/i
const baseOf = (t) => t.toLowerCase().replace(/\(.*?\)/g, '').replace(/ - .*$/, '').replace(/ for .*$/, '').replace(/\b(major|minor|version \d+|\d{4}|no\. ?\d+|number \d+|one|two|three|four|five)\b/g, '').replace(/\s+/g, ' ').trim()
const secs = (t) => String(t || '0').split(':').reduce((a, x) => a * 60 + Number(x), 0)
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
const fileFor = (title) => `k-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.mp3`

async function main() {
  const pieces = await (await fetch(`${BASE}/pieces.json`)).json()
  const pool = pieces.filter((p) => p.feel && p.filename && !BAD.test(p.feel) && /Calming|Relaxed|Somber|Uplifting|Mysterious|Mystical|Bright|Dark/.test(p.feel)
    && secs(p.length) >= 75 && !USED.includes(p.title) && (Number(p.bpm) || 0) <= 120)
  const map = fs.existsSync(MAP) ? JSON.parse(fs.readFileSync(MAP, 'utf8')) : {}
  const taken = new Set(Object.values(map).map((m) => m.title))
  const bases = new Set()
  for (const [id, m] of Object.entries(map)) {
    if (OFF.test(m.title) || bases.has(baseOf(m.title))) { fs.rmSync(path.join(OUT, m.file), { force: true }); delete map[id]; continue }
    bases.add(baseOf(m.title))
  }
  const score = (p, mood) => (MOODS[mood].test(p.feel) ? 2 : 0) + (/Piano|Strings|Synth|Pad|Harp|Guitar/.test(p.instruments || '') ? 1 : 0)
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'music-'))
  console.log(`[music] ${pool.length} calm tracks to choose from`)

  for (const e of LIBRARY) {
    const file = map[e.id] && path.join(OUT, map[e.id].file)
    if (file && fs.existsSync(file)) continue
    const mood = (UNIQUE.overrides[e.id] || {}).mood || e.mood
    for (const p of pool.filter((x) => !taken.has(x.title) && !OFF.test(x.title) && !bases.has(baseOf(x.title))).sort((a, b) => score(b, mood) - score(a, mood) || hash(a.title + e.id) - hash(b.title + e.id))) {
      taken.add(p.title)
      bases.add(baseOf(p.title))
      const res = await fetch(`${BASE}/mp3-royaltyfree/${encodeURIComponent(p.filename)}`)
      if (!res.ok) { console.log(`[music] skip ${p.title}: HTTP ${res.status}`); continue }
      const src = path.join(tmp, 'src.mp3')
      fs.writeFileSync(src, Buffer.from(await res.arrayBuffer()))
      const out = fileFor(p.title)
      execFileSync(FFMPEG, ['-v', 'error', '-y', '-i', src, '-af',
        'silenceremove=start_periods=1:start_threshold=-50dB,atrim=0:64,afade=t=out:st=60:d=4,loudnorm=I=-16:TP=-3:LRA=11',
        '-ar', '44100', '-ac', '2', '-b:a', '160k', path.join(OUT, out)], { env: { ...process.env, LD_LIBRARY_PATH: FF } })
      fs.rmSync(src)
      map[e.id] = { file: out, title: p.title }
      fs.writeFileSync(MAP, JSON.stringify(map, null, 1) + '\n')
      console.log(`[music] #${e.id} (${mood}) → ${p.title} [${p.feel}]`)
      break
    }
  }
  fs.rmSync(tmp, { recursive: true, force: true })
  console.log(`[music] ${Object.keys(map).length} entries have their own track`)
}

main().catch((e) => { console.error('[music] FAILED: ' + e.message); process.exit(1) })
