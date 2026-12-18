import React from 'react'
import { Composition, registerRoot } from 'remotion'
import { Post, calcPost } from './Post'
import type { PostProps } from './themes'
import { MIN_TOTAL } from './engine/timeline'

const SAMPLE: PostProps = {
  theme: 'editorial',
  variant: 0,
  lang: 'sw',
  text: 'Ukimya wako ni [jibu] ambalo hawakulitarajia.',
  credit: 'Solitude Script',
  meta: 'Kutoka moyoni',
  secondary: '',
  tag: 'Ukimya',
  index: 1,
  cta: '[Hifadhi] hii kwa siku ngumu.',
  ctaIcon: 'save',
  kicker: 'Asante kwa kusoma',
  handle: '@solitude_script',
  background: '',
  music: 'A1.mp3',
}

const RemotionRoot: React.FC = () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const C = Composition as any
  return (
    <C
      id="Post"
      component={Post}
      durationInFrames={MIN_TOTAL}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={SAMPLE}
      calculateMetadata={calcPost}
    />
  )
}

registerRoot(RemotionRoot)
