// Posts the next Solitude Script video to Instagram. Manual fallback only: scheduled posting runs in
// Supabase (supabase/functions/solitude-post); .github/workflows/solitude-autopost.yml runs this by hand.
//
//   1. Reads the post log (src/data/solitude/posted.json) and picks the next video in order.
//      A missed run is never skipped: the next run posts the video that was due.
//   2. Renders it with Remotion and uploads it to a temporary public host.
//   3. Posts it as a Reel to @solitude_script through the Composio REST API (COMPOSIO_API_KEY).
//   4. Adds it to the post log, which the workflow commits so the website shows it.
//
// Usage: node scripts/publish.js [--dry-run] [--force]
//   --dry-run  check the Composio connection, render and upload, but do not post or log
//   --force    post even if the last post was less than MIN_GAP_HOURS ago
'use strict'

const fs = require('fs')
const path = require('path')
const { render } = require('./render-video')
const { postFor } = require('./post-data')
const { upload } = require('./autopost')

const LOG = path.join(__dirname, '..', '..', 'src', 'data', 'solitude', 'posted.json')
const API = 'https://backend.composio.dev/api/v3'
const IG_USER_ID = '17841477875734146' // @solitude_script
const IG_USERNAME = 'solitude_script' // the only account this script may post to
const MIN_GAP_HOURS = 2

const say = (msg) => process.stderr.write(`[publish] ${msg}\n`)
// On GitHub Actions, also show the outcome as an annotation on the run (readable via the checks API).
const annotate = (level, msg) =>
  process.env.GITHUB_ACTIONS && console.log(`::${level}::${msg.replace(/%/g, '%25').replace(/\r?\n/g, ' ')}`)
const firstLine = (s) => String(s || '').split('\n')[0].trim()
const igTime = (s) => Date.parse(String(s).replace(/([+-]\d\d)(\d\d)$/, '$1:$2'))

async function api(method, route, body) {
  const res = await fetch(API + route, {
    method,
    headers: { 'x-api-key': process.env.COMPOSIO_API_KEY, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let json = null
  try { json = JSON.parse(text) } catch {}
  if (!res.ok || !json) throw new Error(`Composio ${method} ${route}: HTTP ${res.status} ${text.slice(0, 300)}`)
  return json
}

async function tool(slug, args, account) {
  const r = await api('POST', `/tools/execute/${slug}`, { connected_account_id: account, arguments: args })
  if (!r.successful) throw new Error(`${slug} failed: ${JSON.stringify(r.error ?? r).slice(0, 300)}`)
  return r.data
}

// Finds the Composio connection whose Instagram username is solitude_script, and its recent posts.
async function findAccount() {
  const pinned = process.env.COMPOSIO_CONNECTED_ACCOUNT_ID
  const ids = pinned
    ? [pinned]
    : ((await api('GET', '/connected_accounts?toolkit_slugs=instagram&statuses=ACTIVE&limit=50')).items || []).map((a) => a.id)
  const seen = []
  for (const id of ids) {
    try {
      const page = await tool('INSTAGRAM_GET_IG_USER_MEDIA', { ig_user_id: 'me', fields: 'id,caption,permalink,timestamp,username', limit: 25 }, id)
      const recent = page.data || []
      const username = recent.find((m) => m.username)?.username
      seen.push(`${id}=@${username || 'unknown'}`)
      if (username === IG_USERNAME) return { account: id, recent }
    } catch (e) {
      seen.push(`${id}: ${e.message.slice(0, 160)}`)
    }
  }
  throw new Error(`No active Composio Instagram connection for @${IG_USERNAME} (checked ${ids.length}: ${seen.join('; ') || 'none'}). Connect it in the Composio project that COMPOSIO_API_KEY belongs to.`)
}

const logEntry = (slot, post, media) => ({
  slot,
  lang: post.lang,
  entryId: post.entryId,
  theme: post.props.theme,
  quote: firstLine(post.caption).replace(/^“|”$/g, ''),
  permalink: media.permalink,
  mediaId: media.id,
  postedAt: new Date(igTime(media.timestamp) || Date.now()).toISOString(),
})

async function main() {
  const args = process.argv.slice(2)
  const dryRun = args.includes('--dry-run')
  const force = args.includes('--force')
  if (!process.env.COMPOSIO_API_KEY) throw new Error('COMPOSIO_API_KEY is not set (GitHub: Settings → Secrets and variables → Actions)')

  const log = JSON.parse(fs.readFileSync(LOG, 'utf8'))
  const { account, recent } = await findAccount()

  // Next video in order; anything already on Instagram (posted by hand, or a run whose log
  // commit failed) is added to the log and skipped.
  let slot = log.posts.length ? Math.max(...log.posts.map((p) => p.slot)) + 1 : 0
  for (;;) {
    const hit = recent.find((m) => firstLine(m.caption) === firstLine(postFor(slot).caption))
    if (!hit) break
    say(`Slot ${slot} is already on Instagram (${hit.permalink}); logging it`)
    log.posts.push(logEntry(slot, postFor(slot), hit))
    slot++
  }

  const lastAt = Math.max(0, ...log.posts.map((p) => Date.parse(p.postedAt)), ...recent.map((m) => igTime(m.timestamp) || 0))
  const hoursSince = (Date.now() - lastAt) / 3600e3
  if (!force && !dryRun && hoursSince < MIN_GAP_HOURS) {
    say(`Last post was ${hoursSince.toFixed(1)} h ago (< ${MIN_GAP_HOURS} h); not posting now`)
    fs.writeFileSync(LOG, JSON.stringify(log, null, 1) + '\n')
    return
  }

  const post = postFor(slot)
  say(`Next: slot ${slot}, ${post.lang}, ${post.props.theme}: ${firstLine(post.caption)}`)
  const outputPath = path.join(__dirname, '..', 'output', `slot-${slot}-${post.lang}-e${post.entryId}.mp4`)
  fs.mkdirSync(path.dirname(outputPath), { recursive: true })
  await render({ props: post.props, outputPath })

  if (dryRun) {
    const url = upload(outputPath)
    say(`Dry run: rendered and uploaded ${url}; nothing posted`)
    annotate('notice', `Dry run OK: Composio connection ${account} is @${IG_USERNAME}; ${recent.length} recent posts read; next is slot ${slot} (${post.lang}, ${post.props.theme}), rendered and uploaded to ${url}. Nothing posted.`)
    return
  }

  let mediaId = null
  for (let attempt = 1; attempt <= 2 && !mediaId; attempt++) {
    try {
      const videoUrl = upload(outputPath)
      const container = await tool('INSTAGRAM_POST_IG_USER_MEDIA', {
        ig_user_id: IG_USER_ID,
        media_type: 'REELS',
        video_url: videoUrl,
        caption: post.caption,
        share_to_feed: true,
        thumb_offset: Math.round(post.coverMs),
      }, account)
      const published = await tool('INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH', { ig_user_id: IG_USER_ID, creation_id: container.id, max_wait_seconds: 300 }, account)
      mediaId = published.id
    } catch (e) {
      say(`Post attempt ${attempt} failed: ${e.message}`)
      if (attempt === 2) throw e
    }
  }

  const media = await tool('INSTAGRAM_GET_IG_MEDIA', { ig_media_id: mediaId, fields: 'id,permalink,timestamp' }, account)
  log.posts.push(logEntry(slot, post, media))
  fs.writeFileSync(LOG, JSON.stringify(log, null, 1) + '\n')
  say(`Posted slot ${slot}: ${media.permalink}`)
  annotate('notice', `Posted slot ${slot} (${post.lang}, ${post.props.theme}): ${media.permalink}`)
}

main().catch((e) => {
  say('FAILED: ' + e.message)
  annotate('error', 'Solitude autopost failed: ' + e.message)
  process.exit(1)
})
