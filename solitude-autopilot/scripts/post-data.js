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

const KIND_DEFAULTS = {
  original: { credit: { sw: 'Kutoka moyoni', en: 'From the heart' }, meta: '' },
  methali: { credit: { sw: 'Methali ya Kiswahili', en: 'Swahili proverb' }, meta: { sw: 'Hekima ya wahenga', en: 'Wisdom of the elders' } },
}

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
  const { entry: e, lang } = entryFor(slot)
  const other = lang === 'sw' ? 'en' : 'sw'
  const text = e[lang]
  const bgs = listBackgrounds()
  const photos = bgs.filter((f) => /^photo-/i.test(f))
  const inks = bgs.filter((f) => /^ink-/i.test(f))
  const theme = themeFor(slot, text, photos)
  const round = Math.floor(slot / THEMES.length)
  const background = theme === 'cinematic' ? photos[round % photos.length] : theme === 'sun' && inks.length ? inks[round % inks.length] : ''
  const defaults = KIND_DEFAULTS[e.kind] || {}
  const credit = pick(e.credit, lang) || pick(defaults.credit, lang)
  let meta = pick(e.meta, lang) || pick(defaults.meta, lang)
  if (e.kind === 'person' && lang === 'sw' && e.lang0 !== 'sw') meta = meta ? `${meta} · Tafsiri` : 'Tafsiri'
  const [cta, ctaIcon] = CTAS[lang][slot % 3]
  const tag = (TAGS[e.tag] || [e.tag, e.tag])[lang === 'sw' ? 0 : 1]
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
    kicker: KICKER[lang],
    handle: HANDLE,
    background,
    music: `${e.mood}${1 + (slot % 3)}.mp3`,
  }

  const plan = buildPlan(props)
  const quote = plain(text)
  const by = [credit, meta].filter(Boolean).join(' · ')
  const tags = [...HASHTAGS[lang].base, ...HASHTAGS[lang][e.kind]]
  const caption = [
    `“${quote}”`,
    by ? `— ${by}` : '',
    props.secondary ? `(${props.secondary})` : '',
    '',
    PROMPTS[lang][e.kind],
    '',
    ACTIONS[lang],
    '',
    MUSIC_CREDIT[lang],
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
