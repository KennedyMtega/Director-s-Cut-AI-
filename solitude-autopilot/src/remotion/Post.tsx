// One post = the quote (Part A) → curtain → closing card (Part C) → curtain.
// First and last frames are the same solid curtain, so the Reel loops seamlessly.
import React, { useMemo } from 'react'
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame } from 'remotion'
import { useFontsReady } from './fonts'
import { KineticText } from './engine/KineticText'
import { layoutText, measure } from './engine/measure'
import { Curtain, Icon, Txt } from './engine/primitives'
import { CURT, buildPlan } from './engine/timeline'
import type { Plan } from './engine/timeline'
import type { Ctx, Pal, PostProps, ThemeDef } from './themes'
import { THEMES, ax } from './themes'

type PartProps = { p: PostProps; th: ThemeDef; pal: Pal; plan: Plan }

const QuotePart: React.FC<PartProps> = ({ p, th, pal, plan }) => {
  const frame = useCurrentFrame()
  const sc = useMemo(() => th.quote(p, pal), [th, p, pal])
  const L = useMemo(() => layoutText(plan.toks, sc.spec, sc.box), [plan, sc])
  const c: Ctx = { p, pal, frame, len: plan.A, plan, L, part: 'quote' }
  return (
    <AbsoluteFill>
      <th.Bg c={c} />
      <AbsoluteFill style={{ transform: `scale(${1 + 0.035 * (frame / plan.A)})` }}>
      <KineticText L={L} lands={plan.lands} period={plan.period} tPeriod={plan.tPeriod} tBeat={plan.tBeat} focus={plan.focus} reprises={plan.reprises} frame={frame} s={sc.k} seed={p.index} />
      <th.Extras c={c} />
      </AbsoluteFill>
    </AbsoluteFill>
  )
}

const CardPart: React.FC<PartProps> = ({ p, th, pal, plan }) => {
  const frame = useCurrentFrame()
  const sc = useMemo(() => th.card(p, pal), [th, p, pal])
  const L = useMemo(() => layoutText(plan.card.toks, sc.spec, sc.box), [plan, sc])
  const c: Ctx = { p, pal, frame, len: plan.card.len, plan, L, part: 'card' }
  const { ink, muted } = th.ink(pal)
  const al = sc.spec.align
  const x = ax(sc.box, al)
  const tw = measure(p.handle, { family: 'Inter', weight: 600 }, 34).w
  const row = 46 + 18 + tw
  const rx = al === 'left' ? x : al === 'right' ? x - row : x - row / 2
  const hy = L.bottom + 64
  const card = plan.card
  return (
    <AbsoluteFill>
      <th.Bg c={c} />
      <AbsoluteFill style={{ transform: `scale(${1 + 0.02 * (frame / card.len)})` }}>
      <Txt x={x} y={L.top - 84} f={{ family: 'Inter', weight: 600, ls: 0.32 }} size={21} color={muted} frame={frame} at={CURT + 6} align={al} opacity={0.85} upper>{p.kicker}</Txt>
      <KineticText L={L} lands={card.lands} period={card.period} tPeriod={card.tPeriod} tBeat={card.tPeriod + 6} focus={[]} frame={frame} s={sc.k} seed={p.index + 3} />
      <Icon kind={p.ctaIcon} x={rx} y={hy - 4} size={46} color={ink} frame={frame} at={card.tHandle} />
      <Txt x={rx + 64} y={hy} f={{ family: 'Inter', weight: 600 }} size={34} color={ink} frame={frame} at={card.tHandle + 4}>{p.handle}</Txt>
      </AbsoluteFill>
    </AbsoluteFill>
  )
}

export const Post: React.FC<PostProps> = (p) => {
  const ready = useFontsReady()
  const frame = useCurrentFrame()
  const plan = useMemo(() => buildPlan(p), [p])
  const th = THEMES[p.theme] ?? THEMES.poster
  const pal = useMemo(() => th.pal(p.variant), [th, p.variant])
  const [main, accent] = th.curtain(pal)
  const { A, total } = plan
  const curtain =
    frame < CURT ? <Curtain t={frame} kind="reveal" main={main} accent={accent} />
      : frame >= A - CURT && frame < A ? <Curtain t={frame - (A - CURT)} kind="cover" main={main} accent={accent} />
        : frame >= A && frame < A + CURT ? <Curtain t={frame - A} kind="reveal" main={main} accent={accent} />
          : frame >= total - CURT ? <Curtain t={frame - (total - CURT)} kind="cover" main={main} accent={accent} />
            : null
  return (
    <AbsoluteFill style={{ background: main, overflow: 'hidden' }}>
      {ready ? (
        <>
          <Sequence durationInFrames={A} layout="none">
            <QuotePart p={p} th={th} pal={pal} plan={plan} />
          </Sequence>
          <Sequence from={A} durationInFrames={plan.card.len} layout="none">
            <CardPart p={p} th={th} pal={pal} plan={plan} />
          </Sequence>
          {curtain}
        </>
      ) : null}
      {p.music ? (
        <Audio
          src={staticFile(`music/${p.music}`)}
          volume={(f) => interpolate(f, [0, 20, total - 60, total - 2], [0, 0.85, 0.85, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })}
        />
      ) : null}
    </AbsoluteFill>
  )
}

export const calcPost = ({ props }: { props: PostProps }) => ({ durationInFrames: buildPlan(props).total })
