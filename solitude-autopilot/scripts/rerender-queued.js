// Re-renders every waiting quote Reel from the current post-data (its own quote, closing line, page
// number, music and caption) and swaps it in: new file name (so no stale CDN copy is served), row
// updated only while it is still waiting, old file deleted. Safe to stop and run again.
//   node scripts/rerender-queued.js --check   uniqueness report only, changes nothing
//   node scripts/rerender-queued.js --voice   rewrites the voice Reel captions (no rendering)
//   node scripts/rerender-queued.js           renders and swaps
// Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
'use strict'

const fs = require('fs')
const os = require('os')
const path = require('path')
const { postFor } = require('./post-data')
const UNIQUE = require('../data/unique.json')

const BASE = process.env.SUPABASE_URL
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!BASE || !KEY) { console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY'); process.exit(1) }
const H = { apikey: KEY, authorization: `Bearer ${KEY}` }
const BUCKET = 'solitude'
const SUFFIX = '-u1.mp4'
const PLAN = path.join(__dirname, '..', '..', 'src', 'data', 'solitude', 'plan.json')
const VOICE = require('../../src/data/solitude/voice.json')
const plain = (s) => s.replace(/[[\]]/g, '')

async function rest(q, init = {}) {
  const res = await fetch(`${BASE}/rest/v1/${q}`, { ...init, headers: { ...H, 'content-type': 'application/json', ...(init.headers || {}) } })
  if (!res.ok) throw new Error(`${q}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`)
  return res.status === 204 ? null : res.json()
}

async function storage(method, name, body) {
  for (let i = 1; ; i++) {
    const res = await fetch(`${BASE}/storage/v1/object/${BUCKET}/${name}`, {
      method, body, headers: { ...H, ...(body ? { 'content-type': 'video/mp4', 'x-upsert': 'true', 'cache-control': '3600' } : {}) },
    })
    if (res.ok || (method === 'DELETE' && res.status === 404)) return
    if (i >= 4) throw new Error(`${method} ${name}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`)
    await new Promise((r) => setTimeout(r, 4000 * i))
  }
}

/** Every line, set and asset that must not repeat between two posts in the same language. */
function check(rows, posts) {
  const norm = (s) => plain(s).toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim()
  const issues = []
  for (const lang of ['sw', 'en']) {
    const mine = posts.filter((p) => p.lang === lang)
    const seen = {}
    const add = (kind, value, slot) => {
      if (!value) return
      const k = `${kind}:${value}`
      if (seen[k] != null) issues.push(`${lang} ${kind} repeats (slots ${seen[k]} & ${slot}): ${value.slice(0, 70)}`)
      else seen[k] = slot
    }
    for (const r of rows.filter((x) => x.lang === lang && x.status === 'posted')) add('quote', norm(r.quote), r.slot)
    for (const p of mine) {
      add('quote', norm(p.props.text), p.slot)
      add('closing line', norm(p.props.cta), p.slot)
      add('label', norm(p.props.tag), p.slot)
      add('music', p.props.music, p.slot)
      add('hashtags', p.caption.split('\n').pop(), p.slot)
      p.caption.split('\n').slice(1, -1).filter((l) => l && !l.startsWith('—') && !l.startsWith('(')).forEach((l) => add('caption line', l, p.slot))
    }
    // Shared 3-word phrases between quotes, posted quotes and the voice scripts.
    const texts = [
      ...mine.map((p) => [`slot ${p.slot}`, norm(p.props.text)]),
      ...rows.filter((r) => r.lang === lang && r.status === 'posted' && r.series === 'quotes').map((r) => [`posted ${r.slot}`, norm(r.quote)]),
      ...VOICE.map((v, i) => [`voice ${i + 1}`, norm(`${v[lang].title} ${v[lang].text}`)]),
    ]
    const grams = {}
    for (const [who, t] of texts) {
      const w = t.split(' ')
      for (let i = 0; i + 2 < w.length; i++) {
        const g = w.slice(i, i + 3)
        if (g.filter((x) => x.length >= 4).length < 2) continue
        const k = g.join(' ')
        ;(grams[k] = grams[k] || new Set()).add(who)
      }
    }
    for (const [g, who] of Object.entries(grams)) {
      const list = [...who]
      if (list.length > 1 && list.some((x) => x.startsWith('slot'))) issues.push(`${lang} phrase "${g}" in ${list.join(', ')}`)
    }
  }
  return issues
}

async function voice() {
  const rows = await rest('solitude_reels?select=slot,lang,quote,caption,status,due_at,theme&series=eq.voice&order=slot.asc')
  const MUSIC = fs.readdirSync(path.join(__dirname, '..', 'public', 'music')).filter((f) => /^[A-E]\d\.mp3$/.test(f)).sort()
  const TITLES = { A1: 'Heartbreaking', A2: 'Bittersweet', A3: 'At Rest', B1: 'Dark Times', B2: 'Lightless Dawn', C1: 'Sad Trio', C2: 'Wounded', C3: 'Peaceful Desolation', D1: 'Inspired', D2: 'Despair and Triumph', D3: 'Lasting Hope', E1: 'Clean Soul', E2: 'Floating Cities', E3: 'Dreamer' }
  const SERIES = { sw: { hotuba: 'hotuba', hadithi: 'hadithi', methali: 'methali', barua: 'barua' }, en: { hotuba: 'speech', hadithi: 'storytime', methali: 'proverbs', barua: 'letters' } }
  const POOL = { sw: ['sautiyangu', 'kiswahili', 'hamasa', 'maisha', 'tafakari', 'nafsi', 'hekima', 'moyo', 'ujasiri', 'matumaini'], en: ['spokenword', 'voiceover', 'motivation', 'mindset', 'selfgrowth', 'reflection', 'wisdom', 'healing', 'courage', 'hope'] }
  // Pieces 3 and 5 retell quotes that were already posted (Haba na haba; Your silence…): held.
  const REPEATS = [1004, 1005, 1008, 1009]
  const start = new Date(Math.min(...rows.map((r) => Date.parse(r.due_at))))
  let day = 0
  for (const r of rows) {
    const i = r.slot - 1000
    const [head, first] = r.caption.split('\n\n')
    const track = TITLES[(MUSIC[r.slot % MUSIC.length] || '').slice(0, 2)]
    const tags = ['solitudescript', SERIES[r.lang][r.theme] || r.theme, POOL[r.lang][(i * 3) % 10], POOL[r.lang][(i * 7 + 1) % 10]]
    const caption = [head, first, UNIQUE.voice[r.slot], `🎵 ${track ? `“${track}” — ` : ''}Kevin MacLeod (incompetech.com) · CC BY 4.0`, [...new Set(tags)].map((t) => `#${t}`).join(' ')].join('\n\n')
    const patch = { caption }
    if (REPEATS.includes(r.slot) && r.status === 'queued') patch.status = 'held'
    if ((patch.status || r.status) === 'queued') {
      const due = new Date(start)
      due.setUTCDate(start.getUTCDate() + day++)
      patch.due_at = due.toISOString()
    }
    if (r.status === 'posted') continue
    await rest(`solitude_reels?slot=eq.${r.slot}&status=neq.posted`, { method: 'PATCH', body: JSON.stringify(patch) })
    console.log(`[voice] ${r.slot} ${r.lang} ${patch.status || r.status} ${patch.due_at || ''}`)
  }
}

async function main() {
  const mode = process.argv[2] || ''
  if (mode === '--voice') return voice()
  const rows = await rest('solitude_reels?select=slot,lang,entry_id,status,due_at,video_path,quote,series&order=due_at.asc.nullslast,slot.asc')
  const waiting = rows.filter((r) => r.series === 'quotes' && ['queued', 'held'].includes(r.status))
  const posts = waiting.map((r) => ({ ...postFor(r.slot), row: r }))
  const wrong = posts.filter((p) => p.lang !== p.row.lang || p.entryId !== p.row.entry_id)
  if (wrong.length) throw new Error(`plan and table disagree on slots ${wrong.map((p) => p.slot).join(', ')}`)
  const issues = check(rows, posts)
  console.log(issues.length ? issues.join('\n') : `[check] ${posts.length} waiting posts: nothing repeats within a language`)
  if (mode === '--check') return

  const { render } = require('./render-video')
  const plan = JSON.parse(fs.readFileSync(PLAN, 'utf8'))
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rerender-'))
  const record = (p) => {
    const item = plan.items.find((x) => x.slot === p.slot)
    if (item) Object.assign(item, { theme: p.props.theme, quote: plain(p.props.text), byline: [p.props.credit, p.props.meta].filter(Boolean).join(' · '), music: p.props.music, background: p.props.background || null, caption: p.caption })
  }
  let done = 0
  for (const p of posts) {
    const r = p.row
    if (r.video_path && r.video_path.endsWith(SUFFIX)) { record(p); continue }
    if (r.due_at && Date.parse(r.due_at) - Date.now() < 25 * 60e3) { console.log(`[swap] slot ${p.slot}: due too soon, left as is`); continue }
    const started = Date.now()
    const out = path.join(tmp, `slot-${p.slot}.mp4`)
    await render({ props: p.props, outputPath: out })
    const name = `reels/slot-${String(p.slot).padStart(3, '0')}-${p.lang}-e${p.entryId}${SUFFIX}`
    await storage('POST', name, fs.readFileSync(out))
    const quote = plain(p.props.text)
    const byline = [p.props.credit, p.props.meta].filter(Boolean).join(' · ')
    const updated = await rest(`solitude_reels?slot=eq.${p.slot}&status=in.(queued,held)`, {
      method: 'PATCH', headers: { prefer: 'return=representation' },
      body: JSON.stringify({ quote, byline, caption: p.caption, theme: p.props.theme, cover_ms: p.coverMs, video_path: name }),
    })
    if (!updated.length) { await storage('DELETE', name); console.log(`[swap] slot ${p.slot}: posted meanwhile, kept the old one`); continue }
    if (r.video_path && r.video_path !== name) await storage('DELETE', r.video_path)
    record(p)
    fs.rmSync(out, { force: true })
    done++
    console.log(`[swap] slot ${p.slot} ${p.lang} #${p.entryId} ${p.props.theme} done in ${Math.round((Date.now() - started) / 1000)}s (${done} so far)`)
  }
  fs.rmSync(tmp, { recursive: true, force: true })
  fs.writeFileSync(PLAN, JSON.stringify(plan, null, 1) + '\n') // once, at the end (a re-run fills in any swapped earlier)
  console.log(`[swap] finished: ${done} Reels swapped`)
}

main().catch((e) => { console.error('[swap] FAILED: ' + e.message); process.exit(1) })
