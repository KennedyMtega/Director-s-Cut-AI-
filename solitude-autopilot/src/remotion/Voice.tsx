// Voice series Reel: Kennedy's cloned voice (ElevenLabs) with word-by-word captions in sync with the voice,
// a slow moving light on a deep gradient, soft music under the voice, and a closing card.
import React, { useMemo } from 'react'
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { useFontsReady } from './fonts'

export type VWord = { w: string; s: number; e: number }
export type VoiceProps = {
  lang: string; series: string; tag: string; title: string; words: VWord[]
  audio: string; music: string; voiceSec: number; handle: string; outro: string
}

export const V_FPS = 30
const INTRO = 0.8 // seconds before the voice starts
const OUTRO = 3.4 // seconds after it ends
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
const INK = '#f5efe6'

// [top colour, bottom colour, accent] per series
const PALS: Record<string, [string, string, string]> = {
  hotuba: ['#10233a', '#03060c', '#f2c14e'],
  hadithi: ['#123226', '#020907', '#9be3b8'],
  methali: ['#3d1119', '#0b0305', '#ff9a6b'],
  barua: ['#221a42', '#06040e', '#c9b8ff'],
}

// Caption groups: a new group at sentence ends, long pauses, or when the line gets long.
function groups(words: VWord[]): VWord[][] {
  const out: VWord[][] = []
  let cur: VWord[] = []
  let len = 0
  for (const w of words) {
    const prev = cur[cur.length - 1]
    if (prev && (/[.!?…:;]$/.test(prev.w) || len + w.w.length > 24 || (/,$/.test(prev.w) && len > 12) || w.s - prev.e > 0.5)) {
      out.push(cur)
      cur = []
      len = 0
    }
    cur.push(w)
    len += w.w.length + 1
  }
  if (cur.length) out.push(cur)
  return out
}

export const Voice: React.FC<VoiceProps> = (p) => {
  const ready = useFontsReady()
  const frame = useCurrentFrame()
  const { durationInFrames, fps } = useVideoConfig()
  const t = frame / fps - INTRO
  const total = durationInFrames / fps
  const [c1, c2, accent] = PALS[p.series] ?? PALS.hotuba
  const gs = useMemo(() => groups(p.words), [p.words])

  let gi = -1
  for (let i = 0; i < gs.length; i++) if (gs[i][0].s - 0.12 <= t) gi = i
  const g = gi >= 0 ? gs[gi] : null
  const gStart = g ? g[0].s - 0.12 : 0
  const gEnd = gi + 1 < gs.length ? gs[gi + 1][0].s - 0.12 : p.voiceSec + 0.5
  const inP = interpolate(t, [gStart, gStart + 0.22], [0, 1], clamp)
  const outP = interpolate(t, [gEnd - 0.14, gEnd], [1, 0], clamp)
  const ending = t > p.voiceSec + 0.5
  const endP = interpolate(t, [p.voiceSec + 0.5, p.voiceSec + 1.3], [0, 1], clamp)
  const fade = interpolate(frame / fps, [0, 0.4, total - 0.5, total], [0, 1, 1, 0], clamp)
  const lx = 50 + 24 * Math.sin(frame / 150)
  const ly = 40 + 16 * Math.cos(frame / 190)
  const progress = Math.min(1, Math.max(0, t / p.voiceSec))

  return (
    <AbsoluteFill style={{ background: `linear-gradient(165deg, ${c1}, ${c2})`, overflow: 'hidden' }}>
      <AbsoluteFill style={{ background: `radial-gradient(circle at ${lx}% ${ly}%, ${accent}38 0%, transparent 46%)` }} />
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse at center, transparent 50%, rgba(0,0,0,0.6) 100%)' }} />
      {ready ? (
        <AbsoluteFill style={{ opacity: fade }}>
          <div style={{ position: 'absolute', top: 230, left: 90, right: 90, textAlign: 'center' }}>
            <div style={{ fontFamily: 'Inter', fontWeight: 600, fontSize: 26, letterSpacing: '0.42em', color: accent }}>{p.tag}</div>
            <div style={{ fontFamily: '"Playfair Display"', fontWeight: 700, fontStyle: 'italic', fontSize: 52, lineHeight: 1.2, color: INK, marginTop: 24 }}>{p.title}</div>
            <div style={{ width: 70, height: 3, background: accent, margin: '30px auto 0', opacity: 0.85 }} />
          </div>

          {g && !ending ? (
            <div style={{
              position: 'absolute', top: 780, left: 70, right: 70, display: 'flex', flexWrap: 'wrap', justifyContent: 'center',
              opacity: inP * outP, transform: `translateY(${(1 - inP) * 36}px)`,
            }}>
              {g.map((w, i) => {
                const past = t >= w.s
                const active = past && t < (g[i + 1]?.s ?? w.e + 0.35)
                const pop = past ? interpolate(t - w.s, [0, 0.09, 0.26], [1, 1.14, 1], clamp) : 1
                return (
                  <span key={i} style={{
                    fontFamily: 'Anton', fontSize: 100, lineHeight: '126px', margin: '0 15px', textTransform: 'uppercase',
                    color: active ? accent : INK, opacity: past ? 1 : 0.26, display: 'inline-block',
                    transform: `scale(${pop})`, textShadow: '0 6px 30px rgba(0,0,0,0.45)',
                  }}>{w.w}</span>
                )
              })}
            </div>
          ) : null}

          {ending ? (
            <div style={{ position: 'absolute', top: 820, left: 90, right: 90, textAlign: 'center', opacity: endP, transform: `translateY(${(1 - endP) * 30}px)` }}>
              <div style={{ fontFamily: '"Playfair Display"', fontStyle: 'italic', fontWeight: 700, fontSize: 66, color: INK, lineHeight: 1.25 }}>{p.outro}</div>
              <div style={{ fontFamily: 'Inter', fontWeight: 600, fontSize: 40, color: accent, marginTop: 36 }}>{p.handle}</div>
            </div>
          ) : null}

          <div style={{ position: 'absolute', bottom: 200, left: 0, right: 0, textAlign: 'center', fontFamily: 'Inter', fontWeight: 600, fontSize: 30, color: INK, opacity: ending ? 0 : 0.7 }}>{p.handle}</div>
          <div style={{ position: 'absolute', bottom: 160, left: 140, right: 140, height: 4, borderRadius: 2, background: 'rgba(255,255,255,0.15)' }}>
            <div style={{ width: `${progress * 100}%`, height: '100%', borderRadius: 2, background: accent }} />
          </div>
        </AbsoluteFill>
      ) : null}
      <Sequence from={Math.round(INTRO * fps)} layout="none">
        <Audio src={staticFile(p.audio)} />
      </Sequence>
      {p.music ? (
        <Audio src={staticFile(`music/${p.music}`)} loop volume={(f) => interpolate(f, [0, 30, durationInFrames - 60, durationInFrames - 1], [0, 0.1, 0.1, 0], clamp)} />
      ) : null}
    </AbsoluteFill>
  )
}

export const calcVoice = ({ props }: { props: VoiceProps }) => ({
  durationInFrames: Math.ceil((INTRO + props.voiceSec + OUTRO) * V_FPS),
})
