// Sets up the Solitude Script poster in Supabase through the Management API:
// the solitude_reels table and its rows, the solitude-post function, its secret and a 10-minute cron job.
// Safe to re-run: rows keep their status, the function is redeployed, the shared secret is replaced.
//
// Usage: SUPABASE_ACCESS_TOKEN=... node scripts/supabase-setup.js [--seed-only] [--check]
//   --seed-only  only create/refresh the table rows
//   --check      only call the function in check mode (needs SOLITUDE_SECRET_FILE from a full run)
// SOLITUDE_SECRET_FILE: where to keep the shared secret so --check can call the function later.
'use strict'

const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { postFor } = require('./post-data')

const REF = process.env.SUPABASE_PROJECT_REF || 'hiqphnqwdsaajzodlose'
const API = `https://api.supabase.com/v1/projects/${REF}`
const FUNCTION_URL = `https://${REF}.supabase.co/functions/v1/solitude-post`
// In a Claude cloud session the network proxy replaces this placeholder with the saved token.
const TOKEN = process.env.SUPABASE_ACCESS_TOKEN || 'proxy-injected'
const ROOT = path.join(__dirname, '..', '..')
const SECRET_FILE = process.env.SOLITUDE_SECRET_FILE

async function call(method, route, body, headers = {}) {
  const res = await fetch(API + route, { method, headers: { authorization: `Bearer ${TOKEN}`, ...headers }, body })
  const text = await res.text()
  if (!res.ok) throw new Error(`${method} ${route.split('?')[0]}: HTTP ${res.status} ${text.slice(0, 300)}`)
  try { return JSON.parse(text) } catch { return text }
}
const sql = (query) => call('POST', '/database/query', JSON.stringify({ query }), { 'content-type': 'application/json' })
const lit = (v) => (v === null || v === undefined ? 'null' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`)

function seedSql() {
  const plan = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/solitude/plan.json'), 'utf8')).items
  const posted = new Map(JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/solitude/posted.json'), 'utf8')).posts.map((p) => [p.slot, p]))
  const rows = plan.map((it) => {
    const done = posted.get(it.slot)
    const values = [
      it.slot, it.lang, Number(it.entryId), it.theme, it.quote, it.byline || null, it.caption, Math.round(postFor(it.slot).coverMs),
      `reels/slot-${String(it.slot).padStart(3, '0')}-${it.lang}-e${it.entryId}.mp4`, // as in upload-supabase.js
      done ? 'posted' : 'queued', done ? done.mediaId : null, done ? done.permalink : null, done ? done.postedAt : null,
    ]
    return `(${values.map(lit).join(', ')})`
  })
  return `insert into public.solitude_reels
  (slot, lang, entry_id, theme, quote, byline, caption, cover_ms, video_path, status, media_id, permalink, posted_at)
values
${rows.join(',\n')}
on conflict (slot) do update set lang = excluded.lang, entry_id = excluded.entry_id, theme = excluded.theme,
  quote = excluded.quote, byline = excluded.byline, caption = excluded.caption, cover_ms = excluded.cover_ms,
  video_path = excluded.video_path;
select public.solitude_replan();`
}

async function check() {
  const secret = fs.readFileSync(SECRET_FILE, 'utf8').trim()
  const res = await fetch(FUNCTION_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-solitude-secret': secret },
    body: JSON.stringify({ mode: 'check' }),
  })
  console.log(`check: HTTP ${res.status} ${(await res.text()).slice(0, 600)}`)
}

async function main() {
  const args = process.argv.slice(2)
  if (args.includes('--check')) return check()

  if (!args.includes('--seed-only')) {
    await sql(fs.readFileSync(path.join(ROOT, 'supabase/migrations/005_solitude_reels.sql'), 'utf8'))
  }
  await sql(seedSql())
  const counts = await sql(`select status, count(*)::int as reels, min(due_at) as next_due from public.solitude_reels group by status order by status`)
  console.log('table:', JSON.stringify(counts))
  if (args.includes('--seed-only')) return

  const form = new FormData()
  form.append('metadata', JSON.stringify({ name: 'solitude-post', entrypoint_path: 'index.ts', verify_jwt: false }))
  form.append('file', new Blob([fs.readFileSync(path.join(ROOT, 'supabase/functions/solitude-post/index.ts'))], { type: 'application/typescript' }), 'index.ts')
  const fn = await call('POST', '/functions/deploy?slug=solitude-post', form)
  console.log(`function: ${fn.slug || fn.name} version ${fn.version} ${fn.status}`)

  // Shared secret between the cron job (Vault) and the function; never printed.
  const secret = crypto.randomBytes(24).toString('hex')
  await call('POST', '/secrets', JSON.stringify([{ name: 'SOLITUDE_CRON_SECRET', value: secret }]), { 'content-type': 'application/json' })
  await sql(`do $$ begin
  if exists (select 1 from vault.secrets where name = 'solitude_cron_secret') then
    perform vault.update_secret((select id from vault.secrets where name = 'solitude_cron_secret'), ${lit(secret)});
  else
    perform vault.create_secret(${lit(secret)}, 'solitude_cron_secret');
  end if;
end $$;`)
  if (SECRET_FILE) fs.writeFileSync(SECRET_FILE, secret, { mode: 0o600 })

  await sql(`select cron.schedule('solitude-post', '*/10 * * * *', $job$
  select net.http_post(
    url := ${lit(FUNCTION_URL)},
    headers := jsonb_build_object('content-type', 'application/json',
      'x-solitude-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'solitude_cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 145000)
$job$)`)
  const jobs = await sql(`select jobname, schedule, active from cron.job where jobname = 'solitude-post'`)
  console.log('cron:', JSON.stringify(jobs))
  const names = (await call('GET', '/secrets')).map((s) => s.name).filter((n) => !n.startsWith('SUPABASE_'))
  console.log('function secrets:', names.join(', '))
}

main().catch((e) => {
  console.error('[supabase-setup] FAILED: ' + e.message)
  process.exit(1)
})
