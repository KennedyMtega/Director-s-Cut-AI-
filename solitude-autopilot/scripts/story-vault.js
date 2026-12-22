// Long stories are kept out of this public repo until they are released. This saves a story's working
// files (script, drawings, scenes, voice takes) to a PRIVATE Supabase bucket, and brings them back.
//   node scripts/story-vault.js save <story>    stories/<story> → stories bucket
//   node scripts/story-vault.js load <story>    stories bucket → stories/<story>  (never overwrites a folder)
// Finished videos and anything the scripts can rebuild are left out. Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
'use strict'

const fs = require('fs')
const path = require('path')
const { execFileSync } = require('child_process')

const BASE = process.env.SUPABASE_URL
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!BASE || !KEY) { console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY'); process.exit(1) }
const H = { apikey: KEY, authorization: `Bearer ${KEY}` }
const BUCKET = 'stories'
const ROOT = path.join(__dirname, '..', 'stories')
// a fresh address every time: storage caches by address, so after an overwrite the plain one can still serve the old copy
const read = async (name) => Buffer.from(await (await api(`object/authenticated/${BUCKET}/${name}.tar.gz?fresh=${Date.now()}`)).arrayBuffer())

async function api(p, init = {}) {
  const res = await fetch(`${BASE}/storage/v1/${p}`, { ...init, headers: { ...H, ...(init.headers || {}) } })
  if (!res.ok) throw new Error(`${p}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`)
  return res
}

async function privateBucket() {
  const found = (await (await api('bucket')).json()).find((b) => b.id === BUCKET)
  if (found && found.public) throw new Error(`The ${BUCKET} bucket is public: refusing to put an unreleased story in it`)
  if (!found) await api('bucket', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: BUCKET, name: BUCKET, public: false }) })
}

async function save(name) {
  await privateBucket()
  const body = execFileSync('tar', ['cz', '--exclude=out', '--exclude=audio/*.wav', '-C', ROOT, name], { maxBuffer: 64e6 })
  await api(`object/${BUCKET}/${name}.tar.gz`, { method: 'POST', headers: { 'content-type': 'application/gzip', 'cache-control': 'no-cache', 'x-upsert': 'true' }, body })
  if (!(await read(name)).equals(body)) throw new Error('The saved copy does not match')
  const open = await fetch(`${BASE}/storage/v1/object/public/${BUCKET}/${name}.tar.gz`)
  if (open.ok) throw new Error('The saved copy can be read without a key')
  console.log(`saved ${name}: ${(body.length / 1e6).toFixed(1)} MB, read back identical, not readable without the key`)
}

async function load(name) {
  if (fs.existsSync(path.join(ROOT, name))) throw new Error(`stories/${name} already exists here`)
  const body = await read(name)
  fs.mkdirSync(ROOT, { recursive: true })
  execFileSync('tar', ['xz', '-C', ROOT], { input: body })
  console.log(`loaded stories/${name}`)
}

const [step, name] = process.argv.slice(2)
if (!{ save, load }[step] || !/^[a-z0-9-]+$/.test(name || '')) { console.error('Usage: node scripts/story-vault.js save|load <story-name>'); process.exit(1) }
;({ save, load })[step](name).catch((e) => { console.error(e.message); process.exit(1) })
