// Decides what goes out in each 4-hour slot: which entry, which language, which look, which music,
// plus the caption, title and tags. English and Swahili are separate posts in different slots.
'use strict'

const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..')
const LIBRARY = require('../data/library.json')
const HANDLE = '@solitude_script'
const MUSIC_CREDIT = { sw: 'Muziki: Kevin MacLeod (incompetech.com) — CC BY 4.0', en: 'Music: Kevin MacLeod (incompetech.com) — CC BY 4.0' }

/** Loads a TypeScript module from src (used for the shared timeline, so durations match the video exactly). */
function requireTs(file) {
  const ts = require('typescript')
  const out = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 } }).outputText
  const mod = { exports: {} }
  new Function('module', 'exports', 'require', out)(mod, mod.exports, require)
  return mod.exports
}
const { buildPlan, FPS } = requireTs(path.join(ROOT, 'src', 'remotion', 'engine', 'timeline.ts'))

const TAGS = {
  silence: ['Ukimya', 'Silence'], heart: ['Moyo', 'Heart'], path: ['Njia', 'Path'], peace: ['Amani', 'Peace'], rest: ['Pumziko', 'Rest'],
  dawn: ['Alfajiri', 'Dawn'], solitude: ['Upweke', 'Solitude'], growth: ['Ukuaji', 'Growth'], victory: ['Ushindi', 'Victory'], bloom: ['Kuchanua', 'Bloom'],
  healing: ['Uponyaji', 'Healing'], worth: ['Thamani', 'Worth'], step: ['Hatua', 'Step'], home: ['Makao', 'Home'], tears: ['Machozi', 'Tears'],
  journey: ['Safari', 'Journey'], strength: ['Nguvu', 'Strength'], tomorrow: ['Kesho', 'Tomorrow'], patience: ['Subira', 'Patience'], unity: ['Umoja', 'Unity'],
  early: ['Mapema', 'Early'], lessons: ['Mafunzo', 'Lessons'], will: ['Nia', 'Will'], effort: ['Bidii', 'Effort'], words: ['Maneno', 'Words'],
  haste: ['Haraka', 'Haste'], promise: ['Ahadi', 'Promise'], humility: ['Unyenyekevu', 'Humility'], knowledge: ['Elimu', 'Knowledge'], wisdom: ['Hekima', 'Wisdom'],
  loyalty: ['Uaminifu', 'Loyalty'], humanity: ['Utu', 'Humanity'], morning: ['Asubuhi', 'Morning'], courage: ['Ujasiri', 'Courage'], choice: ['Chaguo', 'Choice'],
  equality: ['Usawa', 'Equality'], story: ['Hadithi', 'Story'], mind: ['Akili', 'Mind'], change: ['Badiliko', 'Change'], pain: ['Maumivu', 'Pain'],
  hope: ['Matumaini', 'Hope'], life: ['Maisha', 'Life'], start: ['Mwanzo', 'Beginning'], dream: ['Ndoto', 'Dream'], light: ['Nuru', 'Light'],
  overcome: ['Ushindi', 'Overcoming'], forward: ['Mbele', 'Forward'], water: ['Maji', 'Water'], world: ['Dunia', 'World'], character: ['Tabia', 'Character'],
  return: ['Kurudi', 'Return'], rise: ['Inuka', 'Rise'], gratitude: ['Shukrani', 'Gratitude'], stars: ['Nyota', 'Stars'], family: ['Familia', 'Family'],
  mountains: ['Milima', 'Mountains'],
}

// No fixed flourish lines ("From the heart", "Wisdom of the elders"): they repeated on every post.
const KIND_DEFAULTS = {
  original: { credit: '', meta: '' },
  methali: { credit: { sw: 'Methali ya Kiswahili', en: 'Swahili proverb' }, meta: '' },
}

// Uniqueness layer (data/unique.json): replacement quotes, one closing line per post, and one
// music track per entry (data/music.json, made by scripts/fetch-music.js), so nothing repeats
// between two posts in the same language.
const UNIQUE = require('../data/unique.json')
const MUSIC_MAP = path.join(ROOT, 'data', 'music.json')
const TRACKS = fs.existsSync(MUSIC_MAP) ? JSON.parse(fs.readFileSync(MUSIC_MAP, 'utf8')) : {}
const POOL = {
  sw: ['kiswahili', 'maisha', 'hekima', 'motisha', 'tanzania', 'kenya', 'uganda', 'afrikamashariki', 'busara', 'nafsi', 'tafakari', 'mafunzo', 'ukuaji', 'matumaini', 'amani', 'moyo'],
  en: ['wisdom', 'motivation', 'mindset', 'africa', 'selfgrowth', 'healing', 'reflection', 'innerpeace', 'dailyquotes', 'lifelessons', 'perspective', 'quoteoftheday', 'eastafrica', 'kenya', 'tanzania', 'deepthoughts'],
}
const slug = (s) => s.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase()
/** Brand tag + the post's topic + two pool tags picked by page number: no two posts share a set. */
function hashtags(lang, label, page) {
  const topic = slug(label)
  const pool = POOL[lang].filter((t) => t !== topic)
  const a = (page * 3) % pool.length
  let b = (page * 7 + 5) % pool.length
  if (b === a) b = (b + 1) % pool.length
  return ['solitudescript', topic, pool[a], pool[b]].filter(Boolean)
}
const iconFor = (line) =>
  /hifadhi|isome|rudi hapa|kumbuka|save|keep|bookmark|screenshot|hold on|return to|read this|remember|come back/i.test(line) ? 'save'
    : /mtumie|mwonyeshe|shiriki|mpelekee|mwandikie|mpigie|mtag|mwite|mtaje|send|pass this|share|forward|give this|tag /i.test(line) ? 'send' : 'follow'

const CTAS = {
  sw: [['[Hifadhi] hii kwa siku ngumu.', 'save'], ['[Mtumie] mtu anayehitaji kusikia hili.', 'send'], ['[Fuata] kwa maneno yanayobaki moyoni.', 'follow']],
  en: [['[Save] this for the hard days.', 'save'], ['[Send] this to someone who needs it.', 'send'], ['[Follow] for words that stay.', 'follow']],
}
const KICKER = { sw: 'Asante kwa kusoma', en: 'Thank you for reading' }
const PROMPTS = {
  sw: {
    original: 'Je, maneno haya yamekukuta wakati sahihi? Tuambie kwenye maoni 👇',
    methali: 'Ni methali gani wazazi wako walikuwa wakiirudia? Iandike hapa chini 👇',
    person: 'Ni sentensi gani iliyobadilisha jinsi unavyoyaona maisha? 👇',
    proverb: 'Hekima haina mipaka ya lugha. Kwenu mnasemaje? 👇',
  },
  en: {
    original: 'Did this find you at the right time? Tell us below 👇',
    methali: 'Swahili wisdom, carried for generations. Which proverb did you grow up with? 👇',
    person: 'Which sentence changed the way you see life? 👇',
    proverb: 'Wisdom has no borders. How do you say this where you are from? 👇',
  },
}
const ACTIONS = { sw: '🔖 Hifadhi · 📤 Tuma kwa rafiki · ➕ Fuata @solitude_script', en: '🔖 Save · 📤 Send to a friend · ➕ Follow @solitude_script' }
const HASHTAGS = {
  sw: { base: ['solitudescript', 'kiswahili', 'hekima', 'maisha', 'motisha', 'tanzania', 'kenya'], original: ['maneno', 'moyo'], methali: ['methali', 'methalizakiswahili'], person: ['nukuu', 'busara'], proverb: ['methali', 'hekimayadunia'] },
  en: { base: ['solitudescript', 'quotes', 'wisdom', 'motivation', 'mindset', 'africa'], original: ['healing', 'selfgrowth'], methali: ['swahiliproverbs', 'africanproverbs'], person: ['famousquotes', 'inspiration'], proverb: ['proverbs', 'worldwisdom'] },
}

const THEMES = ['poster', 'editorial', 'highlighter', 'sun', 'handwritten', 'dusk', 'cinematic']
const MAX_WORDS = { poster: 9, editorial: 20, highlighter: 42, sun: 16, handwritten: 22, dusk: 18, cinematic: 28 }
const LAG = 5 // the other-language version of a quote goes out 11 slots (~2.75 days) later

const pick = (v, lang) => (v == null ? '' : typeof v === 'string' ? v : v[lang] || '')
const plain = (s) => s.replace(/[[\]]/g, '')
const wordCount = (s) => s.trim().split(/\s+/).length
const longest = (s) => Math.max(...plain(s).split(/\s+/).map((w) => w.replace(/[^A-Za-zÀ-ɏḀ-ỿ]/g, '').length))

/** Round-robin through the buckets so the feed alternates: original → methali → person → proverb. */
function order() {
  const buckets = ['original', 'methali', 'person', 'proverb'].map((k) => LIBRARY.filter((e) => e.kind === k))
  const out = []
  for (let i = 0; out.length < LIBRARY.length; i++) for (const b of buckets) if (b[i]) out.push(b[i])
  return out
}
const ORDER = order()

function listBackgrounds() {
  const dir = path.join(ROOT, 'public', 'backgrounds')
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir).filter((f) => /\.(jpe?g|png|webp|gif|mp4|webm|mov)$/i.test(f)).sort()
}

function entryFor(slot) {
  const N = ORDER.length
  const lang = slot % 2 === 0 ? 'sw' : 'en'
  const p = Math.floor(slot / 2)
  const i = lang === 'sw' ? p % N : (((p - LAG) % N) + N) % N
  return { entry: ORDER[i], lang }
}

function themeFor(slot, text, photos) {
  const n = wordCount(text)
  for (let k = 0; k < THEMES.length; k++) {
    const t = THEMES[(slot + k) % THEMES.length]
    if (n > MAX_WORDS[t]) continue
    if (t === 'poster' && longest(text) > 11) continue
    if (t === 'cinematic' && !photos.length) continue
    return t
  }
  return 'highlighter'
}

function postFor(slot) {
  const { entry: base, lang } = entryFor(slot)
  const o = UNIQUE.overrides[base.id] || {}
  // A replaced language takes everything (credit, meta, original text) from the override.
  const e = o[lang] ? { ...o, id: base.id, kind: o.kind || base.kind, mood: o.mood || base.mood } : base
  const other = lang === 'sw' ? 'en' : 'sw'
  const text = e[lang]
  const bgs = listBackgrounds()
  // Only one photo exists, so the photo look would show the same picture again and again: skip it
  // until there is one photo per post.
  const photos = bgs.filter((f) => /^photo-/i.test(f)).length >= 40 ? bgs.filter((f) => /^photo-/i.test(f)) : []
  const inks = bgs.filter((f) => /^ink-/i.test(f))
  const theme = themeFor(slot, text, photos)
  const round = Math.floor(slot / THEMES.length)
  const background = theme === 'cinematic' ? photos[round % photos.length] : theme === 'sun' && inks.length ? inks[round % inks.length] : ''
  const defaults = KIND_DEFAULTS[e.kind] || {}
  const credit = pick(e.credit, lang) || pick(defaults.credit, lang)
  let meta = pick(e.meta, lang) || pick(defaults.meta, lang)
  if (e.kind === 'person' && lang === 'sw' && e.lang0 !== 'sw') meta = meta ? `${meta} · Tafsiri` : 'Tafsiri'
  const page = Math.floor(slot / 2) + 1
  const line = (UNIQUE.lines[base.id] || {})[lang]
  const [cta, ctaIcon] = line ? [line, iconFor(line)] : CTAS[lang][slot % 3]
  const tag = pick(o.label, lang) || (TAGS[base.tag] || [base.tag, base.tag])[lang === 'sw' ? 0 : 1]
  const track = TRACKS[base.id]
  const props = {
    theme,
    variant: round + e.id,
    lang,
    text,
    credit,
    meta,
    secondary: e.orig && e.lang0 !== lang && e.lang0 !== other ? e.orig : '',
    tag,
    index: slot + 1,
    cta,
    ctaIcon,
    kicker: line ? '' : KICKER[lang], // the old kicker was the same words on every end card
    handle: HANDLE,
    background,
    music: track ? track.file : `${e.mood}${1 + (slot % 3)}.mp3`,
  }

  const plan = buildPlan(props)
  const quote = plain(text)
  const by = [credit, meta].filter(Boolean).join(' · ')
  const tags = line ? hashtags(lang, tag, page) : [...HASHTAGS[lang].base, ...HASHTAGS[lang][e.kind]]
  const caption = [
    `“${quote}”`,
    by ? `— ${by}` : '',
    props.secondary ? `(${props.secondary})` : '',
    '',
    line ? plain(line) : PROMPTS[lang][e.kind],
    '',
    line ? '' : ACTIONS[lang],
    '',
    track ? `🎵 “${track.title}” — Kevin MacLeod (incompetech.com) · CC BY 4.0` : MUSIC_CREDIT[lang],
    '',
    tags.map((t) => `#${t}`).join(' '),
  ].filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n').replace(/\n{3,}/g, '\n\n')
  let title = `${quote}${credit && e.kind !== 'original' ? ` — ${credit}` : ''}`
  if (title.length > 88) title = title.slice(0, 85).replace(/\s+\S*$/, '') + '…'
  title += ' #shorts'
  return {
    slot,
    entryId: e.id,
    lang,
    props,
    durationSec: plan.total / FPS,
    coverMs: Math.round(((plan.tSecondary + 45) / FPS) * 1000),
    caption,
    title,
    tags: [...tags, 'shorts', lang === 'sw' ? 'swahili' : 'english'],
  }
}

module.exports = { postFor, entryFor, ORDER, buildPlan, LIBRARY }

if (require.main === module) {
  const from = Number(process.argv[2] || 0)
  const n = Number(process.argv[3] || 8)
  for (let s = from; s < from + n; s++) {
    const p = postFor(s)
    process.stdout.write(`${s}\t${p.lang}\t#${p.entryId}\t${p.props.theme}/${p.props.variant}\t${p.durationSec.toFixed(1)}s\t${plain(p.props.text)}\n`)
  }
}
