#!/usr/bin/env node
// Voice series: Kennedy Mtega's cloned ElevenLabs voice → Remotion "Voice" video → Supabase Storage → scheduled.
// Each new Reel starts "held": watch it on the dashboard (Content → Voice series) and press Resume to approve.
// The Supabase poster then posts it to Instagram at its 18:00 EAT slot (one a day, Swahili and English on
// separate days) and, with ZERNIO_API_KEY set in Supabase, to TikTok and YouTube too.
//
// Usage (from solitude-autopilot/): node scripts/voice-batch.js [--limit N] [--dry]
// Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ELEVENLABS_API_KEY (in the cloud session the proxy adds it),
//      VOICE_ID (default: the cloned voice "Kennedy Mtega"), VOICE_MODELS (default eleven_v4,eleven_v3).
// Scripts: ../src/data/solitude/voice.json. Add pieces there and run again: finished ones are skipped.
'use strict'

const fs = require('fs')
const os = require('os')
const path = require('path')
const { getBundle, PUBLIC_DIR } = require('./render-video')

const ROOT = path.join(__dirname, '..')
const PIECES = require(path.join(ROOT, '..', 'src', 'data', 'solitude', 'voice.json'))
const SB = process.env.SUPABASE_URL
const SRK = process.env.SUPABASE_SERVICE_ROLE_KEY
const XI = process.env.ELEVENLABS_API_KEY || 'proxy-injected'
const EL = 'https://api.elevenlabs.io/v1'
const VOICE_ID = process.env.VOICE_ID || 'lIDYAxH4ax1W7uA1LRTo' // "Kennedy Mtega" (cloned)
const MODELS = (process.env.VOICE_MODELS || 'eleven_v4,eleven_v3').split(',')
const POST_HOUR_UTC = 15 // 18:00 EAT
const SERIES = { hotuba: ['HOTUBA', 'SPEECH'], hadithi: ['HADITHI', 'STORY'], methali: ['METHALI', 'PROVERB'], barua: ['BARUA', 'LETTER'] }
const TAGS = { hotuba: ['#hotuba', '#speech'], hadithi: ['#hadithi', '#storytime'], methali: ['#methali', '#proverbs'], barua: ['#barua', '#selflove'] }
// The original A1–E3 set only: the k-*.mp3 tracks each belong to one quote (data/music.json).
const MUSIC = fs.readdirSync(path.join(PUBLIC_DIR, 'music')).filter((f) => /^[A-E]\d\.mp3$/.test(f)).sort()
const argv = process.argv.slice(2)
const LIMIT = Number(argv[argv.indexOf('--limit') + 1]) || 99
const DRY = argv.includes('--dry')

async function sb(method, route, body, extra = {}) {
  const r = await fetch(`${SB}/rest/v1/${route}`, {
    method, headers: { apikey: SRK, authorization: `Bearer ${SRK}`, 'content-type': 'application/json', ...extra },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const t = await r.text()
  if (!r.ok) throw new Error(`${method} ${route.split('?')[0]}: HTTP ${r.status} ${t.slice(0, 200)}`)
  return t ? JSON.parse(t) : null
}

async function upload(dest, file) {
  const r = await fetch(`${SB}/storage/v1/object/solitude/${dest}`, {
    method: 'POST', headers: { apikey: SRK, authorization: `Bearer ${SRK}`, 'content-type': 'video/mp4', 'x-upsert': 'true' },
    body: fs.readFileSync(file),
  })
  if (!r.ok) throw new Error(`upload ${dest}: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`)
}

// Character timings from ElevenLabs → words with start/end seconds.
function wordsOf(a) {
  const out = []
  let cur = null
  a.characters.forEach((ch, i) => {
    if (/\s/.test(ch)) { if (cur) out.push(cur); cur = null; return }
    if (!cur) cur = { w: '', s: a.character_start_times_seconds[i], e: 0 }
    cur.w += ch
    cur.e = a.character_end_times_seconds[i]
  })
  if (cur) out.push(cur)
  return out
}

// Fallback when a model returns no timings: ElevenLabs speech-to-text (Scribe) gives word timings.
async function stt(audio, lang) {
  const fd = new FormData()
  fd.append('model_id', 'scribe_v1')
  fd.append('timestamps_granularity', 'word')
  fd.append('language_code', lang === 'sw' ? 'swa' : 'eng')
  fd.append('file', new Blob([audio], { type: 'audio/mpeg' }), 'voice.mp3')
  const r = await fetch(`${EL}/speech-to-text`, { method: 'POST', headers: { 'xi-api-key': XI }, body: fd })
  if (!r.ok) throw new Error(`speech-to-text: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`)
  return (await r.json()).words.filter((w) => w.type === 'word').map((w) => ({ w: w.text, s: w.start, e: w.end }))
}

async function tts(text, lang) {
  for (const model of MODELS) {
    const r = await fetch(`${EL}/text-to-speech/${VOICE_ID}/with-timestamps?output_format=mp3_44100_128`, {
      method: 'POST', headers: { 'xi-api-key': XI, 'content-type': 'application/json' },
      body: JSON.stringify({ text, model_id: model }),
    })
    if (!r.ok) { console.log(`  ${model}: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`); continue }
    const j = await r.json()
    if (!j.audio_base64) continue
    const audio = Buffer.from(j.audio_base64, 'base64')
    const al = j.alignment || j.normalized_alignment
    const words = al && al.characters?.length ? wordsOf(al) : await stt(audio, lang)
    if (words.length) return { audio, words, model }
  }
  throw new Error('ElevenLabs: no model produced audio')
}

// Every caption line must be its own: each piece brings an "ask" line per language in voice.json,
// and the hashtags rotate by slot, so no two voice Reels share a line or a tag set.
const VOICE_POOL = { sw: ['sautiyangu', 'kiswahili', 'hamasa', 'maisha', 'tafakari', 'nafsi', 'hekima', 'moyo', 'ujasiri', 'matumaini'], en: ['spokenword', 'voiceover', 'motivation', 'mindset', 'selfgrowth', 'reflection', 'wisdom', 'healing', 'courage', 'hope'] }
function caption(j) {
  const ask = j.piece[j.lang].ask
  if (!ask) throw new Error(`"${j.title}" needs an "ask" line in voice.json (one per piece and language)`)
  const first = j.text.split(/(?<=[.!?:])\s/)[0]
  const [twSw, twEn] = TAGS[j.piece.series]
  const i = j.slot - 1000
  const tags = [...new Set(['SolitudeScript', j.lang === 'sw' ? twSw.replace('#', '') : twEn.replace('#', ''), VOICE_POOL[j.lang][(i * 3) % 10], VOICE_POOL[j.lang][(i * 7 + 1) % 10]])]
  return `🎙️ ${j.title}\n\n${first}\n\n${ask}\n\n🎵 Kevin MacLeod (incompetech.com) · CC BY 4.0\n\n${tags.map((t) => `#${t}`).join(' ')}`
}

async function main() {
  if (!SB || !SRK) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY')
  const v = await fetch(`${EL}/voices/${VOICE_ID}`, { headers: { 'xi-api-key': XI } }).then((r) => r.json())
  if (!v.name) throw new Error(`ElevenLabs voice ${VOICE_ID} not found: ${JSON.stringify(v).slice(0, 200)}`)
  console.log(`Voice: ${v.name} (${v.category})`)

  const have = new Set((await sb('GET', 'solitude_reels?select=slot&series=eq.voice')).map((r) => r.slot))
  const [last] = await sb('GET', 'solitude_reels?select=due_at&series=eq.voice&order=due_at.desc.nullslast&limit=1')
  const todo = []
  PIECES.forEach((piece, i) => ['sw', 'en'].forEach((lang, k) => {
    const slot = 1000 + i * 2 + k
    if (piece[lang] && !have.has(slot)) todo.push({ slot, i, lang, piece, ...piece[lang] })
  }))
  const jobs = todo.slice(0, LIMIT)
  console.log(`${jobs.length} voice Reels to make (${todo.length} not made yet)`)
  if (DRY || !jobs.length) return

  const vdir = path.join(PUBLIC_DIR, 'voice')
  fs.mkdirSync(vdir, { recursive: true })
  for (const j of jobs) {
    const { audio, words, model } = await tts(j.text, j.lang)
    j.file = `voice/v${j.slot}.mp3`
    fs.writeFileSync(path.join(PUBLIC_DIR, j.file), audio)
    j.words = words
    j.voiceSec = words[words.length - 1].e + 0.3
    console.log(`voice ${j.slot} ${j.lang} (${model}): ${j.voiceSec.toFixed(1)} s, ${words.length} words`)
  }

  const { renderMedia, selectComposition } = require('@remotion/renderer')
  const serveUrl = await getBundle() // after the audio is written: the bundle copies public/
  const out = path.join(ROOT, 'out')
  fs.mkdirSync(out, { recursive: true })
  let day = new Date(last?.due_at ? Date.parse(last.due_at) + 864e5 : Date.now() + 864e5)
  day.setUTCHours(POST_HOUR_UTC, 0, 0, 0)
  for (const j of jobs) {
    const [sw, en] = SERIES[j.piece.series]
    const props = {
      lang: j.lang, series: j.piece.series, tag: j.lang === 'sw' ? sw : en, title: j.title, words: j.words, audio: j.file,
      music: MUSIC[j.slot % MUSIC.length], voiceSec: j.voiceSec, handle: '@solitude_script',
      outro: j.lang === 'sw' ? 'Fuata kwa sauti zaidi.' : 'Follow for more.',
    }
    const composition = await selectComposition({ serveUrl, id: 'Voice', inputProps: props })
    const file = path.join(out, `voice-${j.slot}.mp4`)
    await renderMedia({
      composition, serveUrl, codec: 'h264', crf: Number(process.env.RENDER_CRF) || 22, pixelFormat: 'yuv420p',
      concurrency: Number(process.env.RENDER_CONCURRENCY) || os.cpus().length, audioBitrate: '192k', outputLocation: file, inputProps: props,
    })
    const video_path = `reels/voice-${j.slot}-${j.lang}.mp4`
    await upload(video_path, file)
    await sb('POST', 'solitude_reels', [{
      slot: j.slot, series: 'voice', lang: j.lang, entry_id: j.i, theme: j.piece.series, quote: j.title,
      byline: j.lang === 'sw' ? sw[0] + sw.slice(1).toLowerCase() : en[0] + en.slice(1).toLowerCase(),
      caption: caption(j), cover_ms: 1500, video_path, due_at: day.toISOString(), status: 'held', // waits for approval
    }], { prefer: 'resolution=merge-duplicates' })
    console.log(`✓ ${j.slot} ${j.lang} "${j.title}" → ${day.toISOString()} (${(fs.statSync(file).size / 1e6).toFixed(1)} MB)`)
    day = new Date(day.getTime() + 864e5)
    fs.rmSync(file)
    fs.rmSync(path.join(PUBLIC_DIR, j.file))
  }
}

main().catch((e) => { console.error(e.message || e); process.exit(1) })
