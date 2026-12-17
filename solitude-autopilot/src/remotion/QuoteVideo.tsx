import React from 'react'
import {
  AbsoluteFill,
  Audio,
  Img,
  OffthreadVideo,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion'
import { Gif } from '@remotion/gif'
import { FONT_BODY, FONT_HOOK, FONT_UI, useBrandFonts } from './fonts'

export interface QuoteVideoProps {
  hook: string
  body: string
  watermark: string
  style: string
  background: string
  music: string
}

const PALETTE: Record<string, { accent: string; from: string; to: string }> = {
  A: { accent: '#c9a7ff', from: '#140b2e', to: '#3a1d5c' },
  B: { accent: '#ff5a5a', from: '#0a0606', to: '#3b0d12' },
  C: { accent: '#7fb6ff', from: '#060d1c', to: '#16325c' },
  D: { accent: '#f5c451', from: '#0d0a03', to: '#3d2c08' },
  E: { accent: '#5ee0a8', from: '#04120d', to: '#0f3d2c' },
}

const HOOK_IN = 0
const BODY_IN = 45
const LINE_GAP = 22

const Background: React.FC<{ src: string; from: string; to: string; accent: string }> = ({ src, from, to, accent }) => {
  const frame = useCurrentFrame()
  const { durationInFrames } = useVideoConfig()
  const zoom = interpolate(frame, [0, durationInFrames], [1.08, 1.22])
  const panX = interpolate(frame, [0, durationInFrames], [-20, 20])
  const media: React.CSSProperties = { width: '100%', height: '100%', objectFit: 'cover' }

  if (src) {
    const url = staticFile(`backgrounds/${src}`)
    const ext = src.split('.').pop()?.toLowerCase()
    return (
      <AbsoluteFill style={{ transform: `scale(${zoom}) translateX(${panX}px)` }}>
        {ext === 'gif' ? (
          <Gif src={url} fit="cover" style={media} />
        ) : ext === 'mp4' || ext === 'webm' || ext === 'mov' ? (
          <OffthreadVideo src={url} muted style={media} />
        ) : (
          <Img src={url} style={media} />
        )}
      </AbsoluteFill>
    )
  }

  const t = frame / 30
  const orbs = [0, 1, 2].map((i) => ({
    x: 50 + Math.sin(t * 0.35 + i * 2.1) * 30,
    y: 35 + i * 22 + Math.cos(t * 0.28 + i) * 8,
  }))
  return (
    <AbsoluteFill style={{ background: `linear-gradient(170deg, ${from} 0%, ${to} 100%)` }}>
      {orbs.map((o, i) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            left: `${o.x}%`,
            top: `${o.y}%`,
            width: 700,
            height: 700,
            transform: 'translate(-50%, -50%)',
            borderRadius: '50%',
            background: `radial-gradient(circle, ${accent}33 0%, transparent 65%)`,
            filter: 'blur(40px)',
          }}
        />
      ))}
    </AbsoluteFill>
  )
}

const Grain: React.FC = () => {
  const frame = useCurrentFrame()
  const seed = frame % 8
  return (
    <AbsoluteFill style={{ opacity: 0.09, mixBlendMode: 'overlay' }}>
      <svg width="100%" height="100%">
        <filter id={`g${seed}`}>
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={seed} />
        </filter>
        <rect width="100%" height="100%" filter={`url(#g${seed})`} />
      </svg>
    </AbsoluteFill>
  )
}

export const QuoteVideo: React.FC<QuoteVideoProps> = ({ hook, body, watermark, style, background, music }) => {
  useBrandFonts()
  const frame = useCurrentFrame()
  const { fps, durationInFrames } = useVideoConfig()
  const p = PALETTE[style] ?? PALETTE.A

  const outro = interpolate(frame, [durationInFrames - 18, durationInFrames], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  })

  const words = hook.toUpperCase().split(/\s+/)
  const lines = body.split('\n').filter(Boolean)

  // Ball hops onto each body line as it appears
  const lineIndex = Math.max(0, Math.min(lines.length - 1, Math.floor((frame - BODY_IN) / LINE_GAP)))
  const hopPhase = ((frame - BODY_IN) % LINE_GAP) / LINE_GAP
  const ballVisible = frame >= BODY_IN - 6
  const ballHop = frame < BODY_IN + lines.length * LINE_GAP
    ? Math.sin(Math.min(1, Math.max(0, hopPhase)) * Math.PI) * 46
    : Math.abs(Math.sin(((frame - BODY_IN) / fps) * Math.PI * 1.6)) * 22
  const ballSquash = 1 + (ballHop < 4 ? 0.25 : 0)

  const progress = frame / durationInFrames

  return (
    <AbsoluteFill style={{ backgroundColor: '#000', overflow: 'hidden' }}>
      {music ? <Audio src={staticFile(`music/${music}`)} volume={(f) => interpolate(f, [0, 10, durationInFrames - 20, durationInFrames], [0, 0.9, 0.9, 0], { extrapolateRight: 'clamp' })} /> : null}

      <Background src={background} from={p.from} to={p.to} accent={p.accent} />

      <AbsoluteFill
        style={{
          background:
            'linear-gradient(180deg, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.25) 30%, rgba(0,0,0,0.45) 55%, rgba(0,0,0,0.85) 100%)',
        }}
      />
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse at center, transparent 40%, rgba(0,0,0,0.6) 100%)' }} />
      <Grain />

      <AbsoluteFill style={{ opacity: outro }}>
        <div
          style={{
            position: 'absolute',
            top: 230,
            bottom: 360,
            left: 60,
            right: 60,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {/* Hook — word-by-word punch-in */}
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', columnGap: 20 }}>
            {words.map((w, i) => {
              const s = spring({ frame: frame - HOOK_IN - i * 4, fps, config: { damping: 11, mass: 0.6, stiffness: 160 } })
              return (
                <span
                  key={i}
                  style={{
                    fontFamily: FONT_HOOK,
                    fontSize: 128,
                    lineHeight: 1.0,
                    color: i === words.length - 1 ? p.accent : '#ffffff',
                    letterSpacing: 2,
                    textShadow: '0 6px 40px rgba(0,0,0,0.85)',
                    transform: `translateY(${(1 - s) * 70}px) scale(${0.7 + s * 0.3})`,
                    opacity: Math.min(1, s * 1.4),
                    display: 'inline-block',
                  }}
                >
                  {w}
                </span>
              )
            })}
          </div>

          {/* Accent rule */}
          <div
            style={{
              marginTop: 60,
              marginBottom: 60,
              height: 4,
              borderRadius: 2,
              width: interpolate(frame, [BODY_IN - 15, BODY_IN + 10], [0, 220], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
              background: p.accent,
              boxShadow: `0 0 24px ${p.accent}`,
            }}
          />

          {/* Body lines */}
          {lines.map((line, i) => {
            const start = BODY_IN + i * LINE_GAP
            const o = interpolate(frame, [start, start + 14], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
            const y = interpolate(frame, [start, start + 18], [26, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
            const active = ballVisible && i === lineIndex
            return (
              <div
                key={i}
                style={{
                  position: 'relative',
                  width: '100%',
                  paddingLeft: 40,
                  paddingRight: 40,
                  marginBottom: 26,
                  textAlign: 'center',
                  fontFamily: FONT_BODY,
                  fontStyle: 'italic',
                  fontWeight: active ? 600 : 400,
                  fontSize: 54,
                  lineHeight: 1.22,
                  color: active ? '#ffffff' : '#e6e2dc',
                  textShadow: '0 3px 24px rgba(0,0,0,0.9)',
                  opacity: o,
                  transform: `translateY(${y}px)`,
                }}
              >
                {active ? (
                  <div
                    style={{
                      position: 'absolute',
                      left: -6,
                      top: 18 - ballHop,
                      width: 22,
                      height: 22,
                      borderRadius: '50%',
                      background: p.accent,
                      boxShadow: `0 0 28px ${p.accent}, 0 0 8px #fff`,
                      transform: `scale(${ballSquash}, ${1 / ballSquash})`,
                    }}
                  />
                ) : null}
                {line}
              </div>
            )
          })}
        </div>

        {/* Watermark */}
        <div
          style={{
            position: 'absolute',
            bottom: 200,
            left: 0,
            right: 0,
            textAlign: 'center',
            fontFamily: FONT_UI,
            fontWeight: 600,
            fontSize: 30,
            letterSpacing: 6,
            color: 'rgba(255,255,255,0.75)',
            opacity: interpolate(frame, [30, 50], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
          }}
        >
          {watermark.toUpperCase()}
        </div>
      </AbsoluteFill>

      {/* Retention progress bar */}
      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          height: 8,
          width: `${progress * 100}%`,
          background: p.accent,
          boxShadow: `0 0 16px ${p.accent}`,
        }}
      />
    </AbsoluteFill>
  )
}
