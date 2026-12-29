export type Mat = [number, number, number, number, number, number]
export interface Rect { x: number; y: number; w: number; h: number }
export interface Stop { at: number; color: string }
export type NodeType = 'group' | 'text' | 'logo' | 'image' | 'background' | 'pattern' | 'brush' | 'foilPart' | 'card' | 'stripe' | 'glint' | 'drop' | 'shape' | 'shadow' | 'sheen'
export type Slot = 'headline' | 'product' | 'free' | 'band' | 'bandBg' | 'setNumber' | 'setLabel' | 'separator' | 'bolt' | 'delivery' | 'amount' | 'unit'
export type Bind = 'amount' | 'unit' | 'setCount' | 'setLabel' | 'delivery'
export interface FontCandidate { font: string; spacing: number; slant: number }

/** Türlere özgü bütün ayarlar. Her tür yalnızca kendi alanlarını okur. */
export interface Props {
  w?: number; h?: number; color?: string
  // metin
  text?: string; bind?: Bind; font?: string; weight?: number; size?: number; fit?: 'box' | 'size'
  spacing?: number; slant?: number; lineHeight?: number; align?: 'left' | 'center' | 'right'; embolden?: number
  strokeColor?: string; strokeWidth?: number
  /** Yazının kendi fırça zemini ve zemin açılıp kapanınca dönülecek öteki yazı rengi. */
  bgOn?: boolean; bgColor?: string; bgSeed?: number; altColor?: string
  shadowColor?: string; shadowBlur?: number; shadowX?: number; shadowY?: number; shadowOpacity?: number
  candidates?: FontCandidate[]
  // logo / görsel
  logo?: 'steam-disc' | 'steam-arm'; assetId?: string; gloss?: number
  // arka plan / desen
  fill?: 'solid' | 'linear' | 'radial' | 'image'; stops?: Stop[]; angle?: number; cx?: number; cy?: number
  kind?: string; density?: number; dot?: number; reach?: number; arms?: number; fade?: number; stretch?: number
  // fırça, sabit tohumlu
  seed?: number; roughness?: number; lean?: number
  // folyo / kart
  part?: 'body' | 'top' | 'bottom'; tint?: string | null; frameTint?: string | null; brightness?: number; contrast?: number
  maskPath?: string; feather?: number; interior?: number[]
  // şerit
  path?: string; ox?: number; oy?: number; thickness?: number; reflect?: number
  // parıltı
  rays?: number; intensity?: number; radius?: number
  // damla çizgi / şekil
  r0?: number; r1?: number; shape?: 'rect' | 'ellipse' | 'triangle' | 'line' | 'bolt'; corner?: number
  // gölge
  dx?: number; dy?: number; blur?: number; contact?: number
}
export interface SceneNode {
  id: string; name: string; type: NodeType
  x: number; y: number; rotation: number; scale: number
  opacity: number; visible: boolean; locked: boolean
  children?: string[]; slot?: Slot; p: Props
}
export type XpFormat = 'plain' | 'dotted' | 'short'
export type BandDock = 'bottom' | 'top' | 'hidden' | 'free'
export type Reflow = 'auto' | 'fit' | 'stack' | 'cover'
export interface CustomFont { family: string; assetId: string }
export interface Scene {
  version: number
  canvas: { w: number; h: number }
  lockAspect: boolean
  profile: 'itemsatis' | 'free'
  band: { dock: BandDock; height: number | null }
  reflow: Reflow
  data: {
    xp: number; format: XpFormat; singleLine: boolean; amountCustom: string | null; unitText: string
    xpPerSet: number; setCustom: string | null; setLabel: string; delivery: string
  }
  root: string[]
  nodes: Record<string, SceneNode>
  fonts: CustomFont[]
  guides: { show: boolean; margin: number; snap: boolean; custom: { axis: 'x' | 'y'; at: number }[] }
  listing: { title: string; description: string; deliveryType: 'otomatik' | 'manuel' | 'stoklu'; service: 'seviye' | 'kart' | 'kod'; soldXp: number | null; soldSets: number | null }
}
