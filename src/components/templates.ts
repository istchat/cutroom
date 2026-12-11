import type { AspectKey, TextProps } from '../types'
import type { StringKey } from '../i18n'

export interface Template {
  key: StringKey
  aspect: AspectKey
  bg: string
  /** Text layers this template drops in: content key, style patch, and where it sits. */
  layers: { content: StringKey; patch: Partial<TextProps>; y: number; scale: number; size: number }[]
  fadeIn?: boolean
}

export const TEMPLATES: Template[] = [
  {
    key: 'tpl.hook',
    aspect: '9:16',
    bg: '#000000',
    layers: [
      { content: 'tpl.hookTitle', patch: { color: '#ffffff', fontWeight: 900, backgroundColor: 'transparent', strokeWidth: 0, shadow: true, fontSize: 72 }, y: -260, scale: 1, size: 72 },
      { content: 'tpl.hookSub', patch: { color: '#ff6b1a', fontWeight: 700, backgroundColor: 'transparent', strokeWidth: 0, shadow: true, fontSize: 44 }, y: -150, scale: 1, size: 44 },
    ],
    fadeIn: true,
  },
  {
    key: 'tpl.promo',
    aspect: '1:1',
    bg: '#12121a',
    layers: [
      { content: 'tpl.promoTitle', patch: { color: '#ffffff', fontWeight: 900, backgroundColor: '#ff6b1a', strokeWidth: 0, shadow: false, fontSize: 64 }, y: 0, scale: 1, size: 64 },
    ],
    fadeIn: true,
  },
  {
    key: 'tpl.cinema',
    aspect: '21:9',
    bg: '#000000',
    layers: [
      { content: 'tpl.cinemaTitle', patch: { color: '#f5f5f5', fontWeight: 700, backgroundColor: 'transparent', strokeWidth: 0, shadow: true, fontSize: 56 }, y: 0, scale: 1, size: 56 },
    ],
    fadeIn: true,
  },
  {
    key: 'tpl.caption',
    aspect: '9:16',
    bg: '#000000',
    layers: [
      { content: 'tpl.captionText', patch: { color: '#ffffff', fontWeight: 700, backgroundColor: '#000000', strokeWidth: 0, shadow: false, fontSize: 42 }, y: 300, scale: 1, size: 42 },
    ],
  },
  {
    key: 'tpl.countdown',
    aspect: '9:16',
    bg: '#0b0b10',
    layers: [
      { content: 'tpl.countdownText', patch: { color: '#ff6b1a', fontWeight: 900, backgroundColor: 'transparent', strokeWidth: 0, shadow: true, fontSize: 220 }, y: 0, scale: 1, size: 220 },
    ],
    fadeIn: true,
  },
  {
    key: 'tpl.intro',
    aspect: '16:9',
    bg: '#101014',
    layers: [
      { content: 'tpl.introTitle', patch: { color: '#ffffff', fontWeight: 900, backgroundColor: 'transparent', strokeWidth: 0, shadow: true, fontSize: 96 }, y: -40, scale: 1, size: 96 },
      { content: 'tpl.introSub', patch: { color: '#9aa0aa', fontWeight: 500, backgroundColor: 'transparent', strokeWidth: 0, shadow: false, fontSize: 40 }, y: 70, scale: 1, size: 40 },
    ],
    fadeIn: true,
  },
]
