// Solitude Script autoposter. A Supabase cron job calls this every 10 minutes. When the next Reel
// in public.solitude_reels is due, it posts it to @solitude_script on Instagram through Composio.
// Videos come from the public Storage bucket "solitude" (solitude-autopilot/scripts/upload-supabase.js).
//
// Secrets: COMPOSIO_API_KEY and SOLITUDE_CRON_SECRET (required),
//          COMPOSIO_CONNECTED_ACCOUNT_ID (optional, pins the Instagram connection).
// Body {"mode":"check"}: report the Composio connection and the next Reel without posting.

const SB = Deno.env.get('SUPABASE_URL')!
const SRK = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
// COMPOSIO_API_KEY may be a Composio Connect consumer key (ck_…), used through the Connect MCP server,
// or a project API key, used through the REST API.
const COMPOSIO_REST = 'https://backend.composio.dev/api/v3.1'
const COMPOSIO_MCP = 'https://connect.composio.dev/mcp'
const composioKey = () => Deno.env.get('COMPOSIO_API_KEY') ?? ''
const isConnectKey = () => composioKey().startsWith('ck_')
const IG_USER_ID = '17841477875734146' // @solitude_script
const IG_USERNAME = 'solitude_script' // the only account this function may post to
const BUCKET = 'solitude'
const MIN_GAP_MS = 2 * 3600e3 // never two posts within 2 hours
const TRIES_PER_CONTAINER = 4 // runs (10 min apart) before a stuck upload is started again
const MAX_TRIES = 12 // runs before a Reel is marked failed and skipped

type Reel = {
  slot: number; lang: string; theme: string; caption: string; cover_ms: number; video_path: string
  due_at: string | null; status: string; container_id: string | null; attempts: number
}
type Media = { id: string; caption?: string; permalink?: string; timestamp?: string; username?: string }

const firstLine = (s: unknown) => String(s ?? '').split('\n')[0].trim()
const igTime = (s: unknown) => Date.parse(String(s ?? '').replace(/([+-]\d\d)(\d\d)$/, '$1:$2')) || 0
const errText = (e: unknown) => String(e instanceof Error ? e.message : e).slice(0, 500)

async function db(method: string, route: string, body?: unknown) {
  const res = await fetch(`${SB}/rest/v1/${route}`, {
    method,
    headers: { apikey: SRK, authorization: `Bearer ${SRK}`, 'content-type': 'application/json', prefer: 'return=representation' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`database ${method} ${route}: HTTP ${res.status} ${text.slice(0, 200)}`)
  return text ? JSON.parse(text) : null
}
const update = (slot: number, fields: Record<string, unknown>) =>
  db('PATCH', `solitude_reels?slot=eq.${slot}`, { ...fields, updated_at: new Date().toISOString() })
const replan = () => db('POST', 'rpc/solitude_replan', {})

async function composio(method: string, route: string, body?: unknown) {
  const res = await fetch(COMPOSIO_REST + route, {
    method,
    headers: { 'x-api-key': composioKey(), 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  let json: any = null
  try { json = JSON.parse(text) } catch { /* not JSON */ }
  if (!res.ok || !json) throw new Error(`Composio ${method} ${route.split('?')[0]}: HTTP ${res.status} ${text.slice(0, 300)}`)
  return json
}

async function restTool(slug: string, args: Record<string, unknown>, account: string) {
  const r = await composio('POST', `/tools/execute/${slug}`, { connected_account_id: account, arguments: args })
  if (!r.successful) throw new Error(`${slug}: ${JSON.stringify(r.error ?? r).slice(0, 300)}`)
  return r.data
}

// Minimal MCP client (streamable HTTP) for Composio Connect.
const mcpState = { ready: false, session: '', protocol: '2025-06-18', id: 0 }

async function mcp(method: string, params?: unknown, notification = false) {
  const headers: Record<string, string> = {
    'content-type': 'application/json', accept: 'application/json, text/event-stream', 'x-consumer-api-key': composioKey(),
  }
  if (mcpState.session) headers['mcp-session-id'] = mcpState.session
  if (method !== 'initialize') headers['mcp-protocol-version'] = mcpState.protocol
  const id = notification ? undefined : ++mcpState.id
  const res = await fetch(COMPOSIO_MCP, {
    method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', ...(id ? { id } : {}), method, ...(params ? { params } : {}) }),
  })
  mcpState.session = res.headers.get('mcp-session-id') ?? mcpState.session
  const text = await res.text()
  if (!res.ok) throw new Error(`Composio Connect ${method}: HTTP ${res.status} ${text.slice(0, 300)}`)
  if (notification) return null
  const messages = (res.headers.get('content-type') ?? '').includes('text/event-stream')
    ? text.split('\n').filter((l) => l.startsWith('data:')).map((l) => { try { return JSON.parse(l.slice(5).trim()) } catch { return null } })
    : [JSON.parse(text)]
  const reply = messages.find((m) => m?.id === id)
  if (!reply) throw new Error(`Composio Connect ${method}: no reply (${text.slice(0, 200)})`)
  if (reply.error) throw new Error(`Composio Connect ${method}: ${JSON.stringify(reply.error).slice(0, 300)}`)
  return reply.result
}

// Calls a Composio Connect MCP tool and returns its JSON reply.
async function connectCall(name: string, args: Record<string, unknown>) {
  if (!mcpState.ready) {
    const init = await mcp('initialize', { protocolVersion: mcpState.protocol, capabilities: {}, clientInfo: { name: 'solitude-post', version: '1.0.0' } })
    if (init?.protocolVersion) mcpState.protocol = init.protocolVersion
    await mcp('notifications/initialized', undefined, true)
    mcpState.ready = true
  }
  const result = await mcp('tools/call', { name, arguments: args })
  const text = (result?.content ?? []).map((c: any) => c.text ?? '').join('')
  try {
    return { isError: !!result?.isError, out: JSON.parse(text) }
  } catch {
    throw new Error(`${name}: unexpected reply ${text.slice(0, 300)}`)
  }
}

// The Instagram connections this Composio Connect key can use.
async function connectAccounts(): Promise<{ id: string; username?: string; status?: string }[]> {
  const { out } = await connectCall('COMPOSIO_MANAGE_CONNECTIONS', { toolkits: [{ name: 'instagram', action: 'list' }] })
  return (out?.data?.results?.instagram?.accounts ?? []).map((a: any) => ({ id: a.id, username: a.user_info?.username, status: a.status }))
}

async function connectTool(slug: string, args: Record<string, unknown>, account: string) {
  const { isError, out } = await connectCall('COMPOSIO_MULTI_EXECUTE_TOOL', {
    tools: [{ tool_slug: slug, account, arguments: args }], sync_response_to_workbench: false, thought: 'Solitude Script scheduled Instagram post',
  })
  const result = { isError }
  const first = out?.data?.results?.[0]
  const r = first?.response
  if (result?.isError || !out?.successful || !r?.successful) {
    throw new Error(`${slug}: ${JSON.stringify(r?.error ?? first?.error ?? first ?? out).slice(0, 400)}`)
  }
  return r.data
}

const tool = (slug: string, args: Record<string, unknown>, account: string) =>
  isConnectKey() ? connectTool(slug, args, account) : restTool(slug, args, account)

// The Composio connection whose Instagram username is solitude_script, with its recent posts.
async function findAccount(): Promise<{ account: string; recent: Media[] }> {
  const pinned = Deno.env.get('COMPOSIO_CONNECTED_ACCOUNT_ID')
  let ids: string[]
  if (pinned) {
    ids = [pinned]
  } else if (isConnectKey()) {
    const accounts = await connectAccounts()
    ids = accounts.filter((a) => a.username === IG_USERNAME && a.status === 'active').map((a) => a.id)
    if (!ids.length) {
      const seen = accounts.map((a) => `${a.id}=@${a.username ?? '?'} (${a.status})`).join(', ') || 'no Instagram connections'
      throw new Error(`This Composio Connect key has no active Instagram connection for @${IG_USERNAME}; it sees: ${seen}`)
    }
  } else {
    ids = ((await composio('GET', '/connected_accounts?toolkit_slugs=instagram&statuses=ACTIVE&limit=50')).items ?? []).map((a: any) => a.id)
  }
  const seen: string[] = []
  for (const id of ids) {
    try {
      const page = await tool('INSTAGRAM_GET_IG_USER_MEDIA', { ig_user_id: 'me', fields: 'id,caption,permalink,timestamp,username', limit: 25 }, id)
      const recent: Media[] = page?.data ?? []
      const username = recent.find((m) => m.username)?.username
      seen.push(`${id}=@${username ?? 'unknown'}`)
      if (username === IG_USERNAME) return { account: id, recent }
    } catch (e) {
      seen.push(`${id}: ${errText(e).slice(0, 160)}`)
    }
  }
  throw new Error(`No active Composio Instagram connection for @${IG_USERNAME} (checked ${ids.length}: ${seen.join('; ') || 'none'}). Connect Instagram in the Composio project that COMPOSIO_API_KEY belongs to.`)
}

async function markPosted(reel: Reel, media: Media) {
  await update(reel.slot, {
    status: 'posted', media_id: media.id, permalink: media.permalink ?? null, last_error: null,
    posted_at: new Date(igTime(media.timestamp) || Date.now()).toISOString(),
  })
  await replan()
  // The Reel is on Instagram now; free the space (the free plan has 1 GB). It can be re-rendered any time.
  await fetch(`${SB}/storage/v1/object/${BUCKET}/${reel.video_path}`, {
    method: 'DELETE', headers: { apikey: SRK, authorization: `Bearer ${SRK}` },
  }).catch(() => {})
}

async function publish(reel: Reel, account: string) {
  const published = await tool('INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH', { ig_user_id: IG_USER_ID, creation_id: reel.container_id, max_wait_seconds: 75 }, account)
  const media: Media = await tool('INSTAGRAM_GET_IG_MEDIA', { ig_media_id: published.id, fields: 'id,permalink,timestamp' }, account)
  await markPosted(reel, media)
  return { ok: true, posted: reel.slot, permalink: media.permalink }
}

// Records a failed run. A stuck Instagram upload is started again; after MAX_TRIES the Reel is skipped.
async function failed(reel: Reel, e: unknown, restartUpload: boolean) {
  const attempts = reel.attempts + 1
  const giveUp = attempts >= MAX_TRIES
  await update(reel.slot, {
    attempts, last_error: errText(e),
    ...(giveUp ? { status: 'failed' } : restartUpload ? { status: 'queued', container_id: null } : {}),
  })
  if (giveUp) await replan()
}

async function run(check: boolean) {
  const [reel]: Reel[] = await db('GET', 'solitude_reels?select=*&status=in.(queued,processing)&order=slot.asc&limit=1')
  if (!reel) return { ok: true, done: 'every Reel is posted' }
  const now = Date.now()
  if (!check && reel.status === 'queued' && (!reel.due_at || Date.parse(reel.due_at) > now)) {
    return { ok: true, waiting: reel.slot, due_at: reel.due_at }
  }
  if (!Deno.env.get('COMPOSIO_API_KEY')) {
    const msg = 'The COMPOSIO_API_KEY secret is not set (Supabase: Edge Functions → Secrets)'
    if (!check) await update(reel.slot, { last_error: msg }) // shown on the website's Solitude Reels page
    throw new Error(msg)
  }

  const videoUrl = `${SB}/storage/v1/object/public/${BUCKET}/${reel.video_path}`
  let account: string, recent: Media[]
  try {
    ({ account, recent } = await findAccount())
  } catch (e) {
    if (!check) await update(reel.slot, { last_error: errText(e) })
    throw e
  }

  if (check) {
    const video = await fetch(videoUrl, { method: 'HEAD' })
    return {
      ok: true, via: isConnectKey() ? 'Composio Connect' : 'Composio API', account, username: IG_USERNAME, recentPosts: recent.length,
      next: { slot: reel.slot, lang: reel.lang, theme: reel.theme, due_at: reel.due_at, status: reel.status, video: video.status },
    }
  }

  // Already on Instagram (a run that posted but could not record it): record it, don't post again.
  const hit = recent.find((m) => firstLine(m.caption) === firstLine(reel.caption))
  if (hit) {
    await markPosted(reel, hit)
    return { ok: true, recorded: reel.slot, permalink: hit.permalink }
  }

  if (reel.status === 'processing' && reel.container_id) {
    try {
      return await publish(reel, account)
    } catch (e) {
      await failed(reel, e, (reel.attempts + 1) % TRIES_PER_CONTAINER === 0)
      return { ok: false, processing: reel.slot, error: errText(e) }
    }
  }

  const [last] = await db('GET', 'solitude_reels?select=posted_at&status=eq.posted&order=posted_at.desc&limit=1')
  const lastAt = Math.max(Date.parse(last?.posted_at ?? '') || 0, ...recent.map((m) => igTime(m.timestamp)))
  if (now - lastAt < MIN_GAP_MS) return { ok: true, waiting: reel.slot, reason: 'the last post was under 2 hours ago' }

  try {
    const video = await fetch(videoUrl, { method: 'HEAD' })
    if (!video.ok) throw new Error(`the video is not in storage yet (HTTP ${video.status}): ${reel.video_path}`)
    const container = await tool('INSTAGRAM_POST_IG_USER_MEDIA', {
      ig_user_id: IG_USER_ID, media_type: 'REELS', video_url: videoUrl, caption: reel.caption,
      share_to_feed: true, thumb_offset: reel.cover_ms,
    }, account)
    await update(reel.slot, { status: 'processing', container_id: container.id, last_error: null })
    reel.status = 'processing'
    reel.container_id = container.id
  } catch (e) {
    await failed(reel, e, false)
    throw e
  }
  try {
    return await publish(reel, account)
  } catch (e) {
    await failed(reel, e, false) // usually Instagram is still processing: the next run publishes it
    return { ok: true, processing: reel.slot, note: errText(e) }
  }
}

Deno.serve(async (req) => {
  const secret = Deno.env.get('SOLITUDE_CRON_SECRET')
  if (!secret || req.headers.get('x-solitude-secret') !== secret) return new Response('forbidden', { status: 403 })
  const { mode } = await req.json().catch(() => ({}))
  try {
    const result = await run(mode === 'check')
    console.log(JSON.stringify(result))
    return Response.json(result)
  } catch (e) {
    console.error(errText(e))
    return Response.json({ ok: false, error: errText(e) }, { status: 500 })
  }
})
