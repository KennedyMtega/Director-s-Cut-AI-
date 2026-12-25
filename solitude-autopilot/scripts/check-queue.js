#!/usr/bin/env node
// Is everything there, and does it keep running? One command, one short report:  node scripts/check-queue.js
// Looks at the waiting Reels (is every video really in storage, does one day miss a post, until when do they last), at the posted ones (errors, are they still
// online on YouTube and TikTok) and at the timers. "ok" is fine, "!!" needs work, "--" is worth knowing. It only reads.
// Needs a Supabase access token in SUPABASE_ACCESS_TOKEN (in the cloud session the proxy adds it).
'use strict'
const { spawnSync } = require('child_process')
if (process.env.HTTPS_PROXY && !process.env.NODE_USE_ENV_PROXY) process.exit(spawnSync(process.execPath, process.argv.slice(1), { stdio: 'inherit', env: { ...process.env, NODE_USE_ENV_PROXY: '1', NODE_NO_WARNINGS: '1' } }).status ?? 1)
const REF = process.env.SUPABASE_PROJECT_REF || 'hiqphnqwdsaajzodlose', TOKEN = process.env.SUPABASE_ACCESS_TOKEN || 'proxy-injected', ZONE = 'Africa/Nairobi'
const sql = async (query) => { const r = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, { method: 'POST', headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ query }) }); if (!r.ok) throw new Error(`database: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`); return r.json() }
const line = (ok, text) => { if (ok === false) process.exitCode = 1; console.log(`${ok === null ? '--' : ok ? 'ok' : '!!'} ${text}`) }
const online = async (url, ask) => { for (let i = 0; i < 2; i++) { try { const r = await fetch(ask + encodeURIComponent(url), { signal: AbortSignal.timeout(20000) }); if (r.ok) return true; if (r.status !== 429 && r.status < 500) return false } catch {} await new Promise((f) => setTimeout(f, 1500)) } return null }
const main = async () => {
  const [wait, posted, held, timers] = await Promise.all([
    sql(`select r.slot, r.series, r.lang, to_char(r.due_at at time zone '${ZONE}', 'YYYY-MM-DD') as day, to_char(r.due_at at time zone '${ZONE}', 'HH24:MI') as hour, r.due_at < now() - interval '30 minutes' as late, coalesce((o.metadata->>'size')::bigint, 0) as size from public.solitude_reels r left join storage.objects o on (o.name = r.video_path or o.bucket_id || '/' || o.name = r.video_path) where r.status = 'queued' order by r.due_at`),
    sql(`select slot, last_error, permalink, xpost->'platforms'->'youtube'->>'url' as yt, xpost->'platforms'->'tiktok'->>'url' as tt, xpost->>'state' as state, to_char(posted_at at time zone '${ZONE}', 'DD Mon HH24:MI') as at from public.solitude_reels where status = 'posted' order by posted_at`),
    sql(`select r.slot, r.series, coalesce((o.metadata->>'size')::bigint, 0) as size from public.solitude_reels r left join storage.objects o on (o.name = r.video_path or o.bucket_id || '/' || o.name = r.video_path) where r.status not in ('queued', 'posted')`),
    sql(`select jobname, active from cron.job where jobname ilike '%solitude%' or command ilike '%solitude%' order by 1`)])
  const gone = wait.filter((r) => Number(r.size) < 200000), late = wait.filter((r) => r.late)
  line(!gone.length, `${wait.length} Reels wait, ${gone.length ? `video missing for slots ${gone.map((r) => r.slot).join(', ')}` : 'every video is in storage'}`)
  if (late.length) line(false, `overdue: slots ${late.map((r) => r.slot).join(', ')}`)
  for (const s of [...new Set(wait.map((r) => r.series || 'quotes'))]) {
    const q = wait.filter((r) => (r.series || 'quotes') === s), days = {}; q.forEach((r) => { days[r.day] = (days[r.day] || 0) + 1 })
    const all = Object.keys(days).sort(), most = Math.max(...Object.values(days)), last = all[all.length - 1], left = Math.round((new Date(last) - Date.now()) / 864e5), miss = []
    for (let d = new Date(all[0]); d <= new Date(last); d = new Date(+d + 864e5)) { const k = d.toISOString().slice(0, 10); if ((days[k] || 0) < most && k !== all[0] && k !== last) miss.push(k) }
    line(left > 6 ? true : null, `${s}: ${q.length} (${[...new Set(q.map((r) => r.lang))].map((l) => `${q.filter((r) => r.lang === l).length} ${l}`).join(', ')}), ${most} a day, until ${last}${left > 6 ? '' : `: only ${left} days left, new ones are needed`}`)
    if (miss.length) line(false, `${s}: too few on ${miss.join(', ')}`)
  }
  if (held.length) line(null, `${held.length} held for approval (${held.map((r) => r.slot).join(', ')})${held.some((r) => Number(r.size) < 200000) ? ', !! a video is missing' : ', videos are there'}`)
  const bad = posted.filter((r) => r.last_error); line(!bad.length, `${posted.length} posted, the last one ${posted.length ? posted[posted.length - 1].at : '-'}${bad.length ? `, errors in slots ${bad.map((r) => r.slot).join(', ')}` : ', no errors'}`)
  for (const [name, key, ask] of [['YouTube', 'yt', 'https://www.youtube.com/oembed?format=json&url='], ['TikTok', 'tt', 'https://www.tiktok.com/oembed?url=']]) {
    const q = posted.filter((r) => r[key]), out = []; for (let i = 0; i < q.length; i += 6) out.push(...await Promise.all(q.slice(i, i + 6).map((r) => online(r[key], ask))))
    const off = q.filter((_, i) => out[i] === false), unknown = out.filter((x) => x === null).length; line(!off.length, `${name}: ${q.length - off.length - unknown} of ${q.length} answer${off.length ? `, gone: slots ${off.map((r) => r.slot).join(', ')}` : ''}${unknown ? `, ${unknown} could not be asked now` : ''}`)
  }
  const off = timers.filter((t) => !t.active); line(timers.length > 0 && !off.length, `timers: ${timers.map((t) => t.jobname).join(', ') || 'none'}${off.length ? `, switched off: ${off.map((t) => t.jobname).join(', ')}` : ', all on'}`)
}
main().catch((e) => { console.error('!! ' + e.message); process.exit(1) })
