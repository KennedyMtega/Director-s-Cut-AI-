'use server'

// Buttons on the Content page. Only the admin (ADMIN_EMAIL) may use them.
import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

async function admin() {
  const { data } = await (await createClient()).auth.getUser()
  if (!data.user || data.user.email !== process.env.ADMIN_EMAIL) throw new Error('Not allowed')
  return createAdminClient()
}

const slotOf = (f: FormData) => Number(f.get('slot'))
const refresh = () => revalidatePath('/admin', 'layout')

export async function hold(f: FormData) {
  const db = await admin()
  await db.from('solitude_reels').update({ status: 'held' }).eq('slot', slotOf(f)).eq('status', 'queued')
  refresh()
}

export async function resume(f: FormData) {
  const db = await admin()
  await db.from('solitude_reels').update({ status: 'queued' }).eq('slot', slotOf(f)).eq('status', 'held')
  await db.rpc('solitude_replan')
  refresh()
}

export async function retry(f: FormData) {
  const db = await admin()
  await db.from('solitude_reels').update({ status: 'queued', attempts: 0, container_id: null, last_error: null })
    .eq('slot', slotOf(f)).eq('status', 'failed')
  await db.rpc('solitude_replan')
  refresh()
}

export async function saveCaption(f: FormData) {
  const db = await admin()
  const caption = String(f.get('caption') ?? '').slice(0, 2200)
  if (caption.trim()) await db.from('solitude_reels').update({ caption }).eq('slot', slotOf(f)).neq('status', 'posted')
  refresh()
}

export async function pauseAll() {
  const db = await admin()
  await db.from('solitude_reels').update({ status: 'held' }).eq('status', 'queued')
  refresh()
}

// Voice Reels are left held: each one is approved on its own (Resume) after watching it.
export async function resumeAll() {
  const db = await admin()
  await db.from('solitude_reels').update({ status: 'queued' }).eq('status', 'held').neq('series', 'voice')
  await db.rpc('solitude_replan')
  refresh()
}
