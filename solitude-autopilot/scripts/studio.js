#!/usr/bin/env node
// The studio: Solitude's knowledge base and private files, kept in the database (schema "studio", which no API key can read).
//   node scripts/studio.js read [area]                 the knowledge book, as Markdown
//   node scripts/studio.js pull                        the same, written to studio/KNOWLEDGE.md (kept out of git)
//   node scripts/studio.js push <file.md>              add or update entries (format below)
//   node scripts/studio.js files                       what is saved
//   node scripts/studio.js put <file> <name> [note]    save one file
//   node scripts/studio.js get <name> <file>           bring it back (never overwrites)
//   node scripts/studio.js save-story <story>          stories/<story> → studio (finished videos and rebuildable sound left out)
//   node scripts/studio.js load-story <story>          studio → stories/<story> (never overwrites)
// An entry in a push file:  "### area/slug | kind | Title", then its Markdown body. kind: rule, decision, fact, lesson, how-to, plan.
// Needs a Supabase access token in SUPABASE_ACCESS_TOKEN (in the cloud session the proxy adds it). Nothing private belongs in this file.
'use strict'
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFileSync, spawnSync } = require('child_process')
// Node only uses the machine's proxy when told to: start again with that switched on
if (process.env.HTTPS_PROXY && !process.env.NODE_USE_ENV_PROXY) process.exit(spawnSync(process.execPath, process.argv.slice(1), { stdio: 'inherit', env: { ...process.env, NODE_USE_ENV_PROXY: '1', NODE_NO_WARNINGS: '1' } }).status ?? 1)
const REF = process.env.SUPABASE_PROJECT_REF || 'hiqphnqwdsaajzodlose'
const TOKEN = process.env.SUPABASE_ACCESS_TOKEN || 'proxy-injected'
const ROOT = path.join(__dirname, '..'), PART = 600e3
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex')
const txt = (s) => `convert_from(decode('${Buffer.from(String(s), 'utf8').toString('base64')}', 'base64'), 'utf8')` // any text, safely

async function sql(query, tries = 3) {
  const r = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, { method: 'POST', headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ query }) }).catch((e) => ({ ok: false, status: 0, text: async () => e.message }))
  if (r.ok) return r.json()
  const why = (await r.text()).slice(0, 300)
  if (tries > 1 && (r.status === 0 || r.status === 429 || r.status >= 500)) { await new Promise((ok) => setTimeout(ok, 1500)); return sql(query, tries - 1) }
  throw new Error(`database: HTTP ${r.status} ${why}`)
}
const each = async (list, n, fn) => { const q = [...list]; await Promise.all(Array.from({ length: n }, async () => { while (q.length) await fn(q.shift()) })) }

async function book(area) {
  const [r] = await sql(`select studio.book(${area ? txt(area) : 'null'}) as t`)
  if (!r.t) throw new Error(area ? `nothing saved under "${area}"` : 'the knowledge base is empty')
  return r.t
}
async function push(file) {
  const parts = fs.readFileSync(file, 'utf8').split(/^### (?=[a-z-]+\/[a-z0-9-]+ \|)/m).slice(1), seen = {}
  const rows = parts.map((p, i) => {
    const nl = p.indexOf('\n'), [id, kind, ...title] = p.slice(0, nl).split('|').map((x) => x.trim()), [area, slug] = id.split('/'), body = p.slice(nl).trim()
    if (!body || !title.length) throw new Error(`"${id}" needs a title and a body`)
    if (seen[id]) throw new Error(`"${id}" is there twice`); seen[id] = 1
    return `(${txt(area)}, ${txt(slug)}, ${txt(kind)}, ${txt(title.join('|'))}, ${txt(body)}, ${(i + 1) * 10})`
  })
  if (!rows.length) throw new Error('no entries found')
  const r = await sql(`insert into studio.knowledge as k (area, slug, kind, title, body, sort) values ${rows.join(',\n')}
    on conflict (area, slug) do update set kind = excluded.kind, title = excluded.title, body = excluded.body, sort = excluded.sort,
      updated_at = case when (k.kind, k.title, k.body) is distinct from (excluded.kind, excluded.title, excluded.body) then now() else k.updated_at end
    returning updated_at > now() - interval '5 seconds' as fresh`)
  console.log(`${rows.length} entries saved, ${r.filter((x) => x.fresh).length} of them new or changed`)
}

async function put(name, body, note = '', mime = 'application/octet-stream') {
  if (!/^[a-z0-9][a-z0-9./_-]*$/i.test(name)) throw new Error('a name may use letters, digits, . / _ -')
  const [old] = await sql(`select version, sha256 from studio.files where name = ${txt(name)}`)
  if (old && old.sha256 === sha(body)) return console.log(`${name}: already saved, unchanged`)
  const v = (old ? old.version : 0) + 1, n = Math.max(1, Math.ceil(body.length / PART))
  await sql(`delete from studio.file_parts where name = ${txt(name)} and version >= ${v}`)
  await each([...Array(n).keys()], 3, (i) => sql(`insert into studio.file_parts values (${txt(name)}, ${v}, ${i}, decode('${body.subarray(i * PART, (i + 1) * PART).toString('base64')}', 'base64'))`))
  const [c] = await sql(`select encode(sha256(string_agg(data, ''::bytea order by n)), 'hex') as h from studio.file_parts where name = ${txt(name)} and version = ${v}`)
  if (c.h !== sha(body)) throw new Error(`${name}: the saved copy does not match`)
  await sql(`insert into studio.files (name, version, mime, note, size, sha256) values (${txt(name)}, ${v}, ${txt(mime)}, ${txt(note)}, ${body.length}, '${c.h}')
    on conflict (name) do update set version = excluded.version, mime = excluded.mime, note = coalesce(nullif(excluded.note, ''), studio.files.note), size = excluded.size, sha256 = excluded.sha256, updated_at = now();
    delete from studio.file_parts where name = ${txt(name)} and version < ${v}`)
  console.log(`${name}: ${(body.length / 1e6).toFixed(2)} MB saved, copy checked`)
}
async function get(name) {
  const [f] = await sql(`select version, sha256 from studio.files where name = ${txt(name)}`)
  if (!f) throw new Error(`nothing is saved as "${name}"`)
  const ids = await sql(`select n from studio.file_parts where name = ${txt(name)} and version = ${f.version} order by n`), out = []
  await each(ids, 3, async ({ n }) => { const [p] = await sql(`select encode(data, 'base64') as d from studio.file_parts where name = ${txt(name)} and version = ${f.version} and n = ${n}`); out[n] = Buffer.from(p.d, 'base64') })
  const body = Buffer.concat(out)
  if (sha(body) !== f.sha256) throw new Error(`${name}: what came back does not match`)
  return body
}

const MIME = { '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.json': 'application/json', '.md': 'text/markdown', '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg' }
const story = (s) => { if (!/^[a-z0-9-]+$/.test(s || '')) throw new Error('give the story\'s folder name'); return s }
const fresh = (p) => { if (fs.existsSync(p)) throw new Error(`${p} already exists here`); return p }
const DO = {
  read: async (area) => console.log(await book(area)),
  pull: async () => { const d = path.join(ROOT, 'studio'), t = await book(); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'KNOWLEDGE.md'), t + '\n'); console.log(`studio/KNOWLEDGE.md: ${t.split(/\s+/).length} words`) },
  push,
  files: async () => (await sql(`select name, round(size / 1e6, 2) as mb, to_char(updated_at, 'YYYY-MM-DD') as saved, note from studio.files order by name`)).forEach((f) => console.log(`${f.name}  ${f.mb} MB  ${f.saved}  ${f.note || ''}`)),
  put: async (file, name, note) => put(name, fs.readFileSync(file), note, MIME[path.extname(file).toLowerCase()]),
  get: async (name, file) => { fresh(file); fs.writeFileSync(file, await get(name)); console.log(`${file} written`) },
  'save-story': async (s) => put(`stories/${story(s)}.tar.gz`, execFileSync('tar', ['cz', '--sort=name', '--exclude=out', '--exclude=audio/*.wav', '-C', path.join(ROOT, 'stories'), s], { maxBuffer: 128e6 }), 'Working files of an unreleased story', 'application/gzip'),
  'load-story': async (s) => { fresh(path.join(ROOT, 'stories', story(s))); const body = await get(`stories/${s}.tar.gz`); fs.mkdirSync(path.join(ROOT, 'stories'), { recursive: true }); execFileSync('tar', ['xz', '-C', path.join(ROOT, 'stories')], { input: body }); console.log(`stories/${s} is back`) },
}
const [step, ...args] = process.argv.slice(2)
if (!DO[step]) { console.error('Usage: node scripts/studio.js read|pull|push|files|put|get|save-story|load-story'); process.exit(1) }
DO[step](...args).catch((e) => { console.error(e.message); process.exit(1) })
