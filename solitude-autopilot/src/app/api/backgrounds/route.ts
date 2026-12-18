import { NextRequest, NextResponse } from 'next/server'
import { getBackgrounds, BACKGROUNDS_DIR, BACKGROUND_RE } from '@/lib/renderer'
import path from 'path'
import fs from 'fs'

export async function GET() {
  const files = getBackgrounds()
  return NextResponse.json({ backgrounds: files })
}

export async function POST(req: NextRequest) {
  const formData = await req.formData()
  const file = formData.get('file') as File | null
  if (!file) return NextResponse.json({ error: 'No file' }, { status: 400 })

  const name = path.basename(file.name)
  if (!BACKGROUND_RE.test(name))
    return NextResponse.json({ error: 'Must be an image, GIF or video (jpg, png, webp, gif, mp4, mov, webm)' }, { status: 400 })

  if (!fs.existsSync(BACKGROUNDS_DIR)) fs.mkdirSync(BACKGROUNDS_DIR, { recursive: true })

  const arrayBuf = await file.arrayBuffer()
  const buf = Buffer.from(arrayBuf)
  const dest = path.join(BACKGROUNDS_DIR, name)
  fs.writeFileSync(dest, buf)

  return NextResponse.json({ success: true, filename: name })
}

export async function DELETE(req: NextRequest) {
  const { filename } = await req.json() as { filename: string }
  const fp = path.join(BACKGROUNDS_DIR, path.basename(filename))
  if (fs.existsSync(fp)) fs.unlinkSync(fp)
  return NextResponse.json({ success: true })
}
