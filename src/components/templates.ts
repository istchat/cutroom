import type { AspectKey, TextProps } from '../types'
import type { StringKey } from '../i18n'

export interface Template {
  key: StringKey
  aspect: AspectKey
  bg: string
  /** A real photo behind the card preview, so a template looks like the edit it makes. */
  photo?: string
  /** Text layers this template drops in: content key, style patch, and where it sits. */
  layers: { content: StringKey; patch: Partial<TextProps>; y: number; scale: number; size: number }[]
  fadeIn?: boolean
}

export const TEMPLATES: Template[] = [
  {
    key: 'tpl.hook',
    photo: 'https://images.pexels.com/photos/29204802/pexels-photo-29204802.jpeg?auto=compress&cs=tinysrgb&h=350',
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
    photo: 'https://images.pexels.com/photos/39784928/pexels-photo-39784928.jpeg?auto=compress&cs=tinysrgb&h=350',
    aspect: '1:1',
    bg: '#12121a',
    layers: [
      { content: 'tpl.promoTitle', patch: { color: '#ffffff', fontWeight: 900, backgroundColor: '#ff6b1a', strokeWidth: 0, shadow: false, fontSize: 64 }, y: 0, scale: 1, size: 64 },
    ],
    fadeIn: true,
  },
  {
    key: 'tpl.cinema',
    photo: 'https://images.pexels.com/photos/35291206/pexels-photo-35291206.jpeg?auto=compress&cs=tinysrgb&h=350',
    aspect: '21:9',
    bg: '#000000',
    layers: [
      { content: 'tpl.cinemaTitle', patch: { color: '#f5f5f5', fontWeight: 700, backgroundColor: 'transparent', strokeWidth: 0, shadow: true, fontSize: 56 }, y: 0, scale: 1, size: 56 },
    ],
    fadeIn: true,
  },
  {
    key: 'tpl.caption',
    photo: 'https://images.pexels.com/photos/4781782/pexels-photo-4781782.jpeg?auto=compress&cs=tinysrgb&h=350',
    aspect: '9:16',
    bg: '#000000',
    layers: [
      { content: 'tpl.captionText', patch: { color: '#ffffff', fontWeight: 700, backgroundColor: '#000000', strokeWidth: 0, shadow: false, fontSize: 42 }, y: 300, scale: 1, size: 42 },
    ],
  },
  {
    key: 'tpl.countdown',
    photo: 'https://images.pexels.com/photos/11377054/pexels-photo-11377054.jpeg?auto=compress&cs=tinysrgb&h=350',
    aspect: '9:16',
    bg: '#0b0b10',
    layers: [
      { content: 'tpl.countdownText', patch: { color: '#ff6b1a', fontWeight: 900, backgroundColor: 'transparent', strokeWidth: 0, shadow: true, fontSize: 220 }, y: 0, scale: 1, size: 220 },
    ],
    fadeIn: true,
  },
  {
    key: 'tpl.intro',
    photo: 'https://images.pexels.com/photos/33084529/pexels-photo-33084529.jpeg?auto=compress&cs=tinysrgb&h=350',
    aspect: '16:9',
    bg: '#101014',
    layers: [
      { content: 'tpl.introTitle', patch: { color: '#ffffff', fontWeight: 900, backgroundColor: 'transparent', strokeWidth: 0, shadow: true, fontSize: 96 }, y: -40, scale: 1, size: 96 },
      { content: 'tpl.introSub', patch: { color: '#9aa0aa', fontWeight: 500, backgroundColor: 'transparent', strokeWidth: 0, shadow: false, fontSize: 40 }, y: 70, scale: 1, size: 40 },
    ],
    fadeIn: true,
  },
  {
    key: 'tpl.cream',
    photo: 'https://images.pexels.com/photos/6311392/pexels-photo-6311392.jpeg?auto=compress&cs=tinysrgb&h=350',
    aspect: '9:16',
    bg: '#f4ede2',
    layers: [
      { content: 'tpl.creamTitle', patch: { color: '#2b2018', fontWeight: 800, backgroundColor: 'transparent', strokeWidth: 0, shadow: false, fontSize: 68 }, y: -120, scale: 1, size: 68 },
      { content: 'tpl.creamSub', patch: { color: '#8a6a4a', fontWeight: 500, backgroundColor: 'transparent', strokeWidth: 0, shadow: false, fontSize: 38 }, y: -40, scale: 1, size: 38 },
    ],
  },
  {
    key: 'tpl.yellow',
    aspect: '9:16',
    bg: '#ffe14d',
    layers: [
      { content: 'tpl.yellowTitle', patch: { color: '#111111', fontWeight: 900, backgroundColor: 'transparent', strokeWidth: 0, shadow: false, fontSize: 84 }, y: 0, scale: 1, size: 84 },
      { content: 'tpl.yellowSub', patch: { color: '#111111', fontWeight: 600, backgroundColor: '#ffffff', strokeWidth: 0, shadow: false, fontSize: 36 }, y: 120, scale: 1, size: 36 },
    ],
  },
  {
    key: 'tpl.news',
    aspect: '16:9',
    bg: '#c62828',
    layers: [
      { content: 'tpl.newsTitle', patch: { color: '#ffffff', fontWeight: 800, backgroundColor: 'transparent', strokeWidth: 0, shadow: false, fontSize: 72 }, y: -30, scale: 1, size: 72 },
      { content: 'tpl.newsSub', patch: { color: '#ffd9d9', fontWeight: 500, backgroundColor: 'transparent', strokeWidth: 0, shadow: false, fontSize: 34 }, y: 50, scale: 1, size: 34 },
    ],
  },
  {
    key: 'tpl.pastel',
    photo: 'https://images.pexels.com/photos/4041392/pexels-photo-4041392.jpeg?auto=compress&cs=tinysrgb&h=350',
    aspect: '1:1',
    bg: '#f7d9e3',
    layers: [
      { content: 'tpl.pastelTitle', patch: { color: '#4a2440', fontWeight: 700, backgroundColor: 'transparent', strokeWidth: 0, shadow: false, fontSize: 60 }, y: -60, scale: 1, size: 60 },
      { content: 'tpl.pastelSub', patch: { color: '#7a5a72', fontWeight: 400, backgroundColor: 'transparent', strokeWidth: 0, shadow: false, fontSize: 32 }, y: 20, scale: 1, size: 32 },
    ],
  },
]
