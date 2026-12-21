import React from 'react'
import { Composition, registerRoot } from 'remotion'
import { Post, calcPost } from './Post'
import type { PostProps } from './themes'
import { MIN_TOTAL } from './engine/timeline'
import { Voice, V_FPS, calcVoice } from './Voice'
import type { VoiceProps } from './Voice'

const VOICE_SAMPLE: VoiceProps = {
  lang: 'sw', series: 'hotuba', tag: 'HOTUBA', title: 'Anza Kabla Hujawa Tayari',
  words: [{ w: 'Nisikilize.', s: 0, e: 0.8 }], audio: 'voice/sample.mp3', music: 'A1.mp3', voiceSec: 6,
  handle: '@solitude_script', outro: 'Fuata kwa sauti zaidi.',
}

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
    <>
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
      <C
        id="Voice"
        component={Voice}
        durationInFrames={300}
        fps={V_FPS}
        width={1080}
        height={1920}
        defaultProps={VOICE_SAMPLE}
        calculateMetadata={calcVoice}
      />
    </>
  )
}

registerRoot(RemotionRoot)
