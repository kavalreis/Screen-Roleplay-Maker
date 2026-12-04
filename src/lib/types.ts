export type Mode = "samp" | "gtav";
export type HAlign = "left" | "center" | "right";
export type VAlign = "top" | "middle" | "bottom";
export type LayerKind = "top" | "bottom" | "extra";
export type FitMode = "fit" | "fill" | "original";
export type ExportFormat = "png" | "jpeg" | "webp";

export interface ShadowStyle {
  enabled: boolean;
  offsetX: number;
  offsetY: number;
  color: string; // #rrggbb
}

export interface OutlineStyle {
  enabled: boolean;
  width: number; // px at canvas resolution
  color: string;
}

export interface TextStyle {
  fontFamily: string;
  fontSize: number; // px at canvas resolution
  bold: boolean;
  lineHeight: number; // multiplier of fontSize
  letterSpacing: number; // px
  color: string; // default text colour, #rrggbb
  meColor: string; // colour of lines detected as /me (start with "*"), #rrggbb
  opacity: number; // 0..1
  shadow: ShadowStyle;
  outline: OutlineStyle;
}

export interface TextLayer {
  id: string;
  kind: LayerKind;
  name: string;
  text: string; // original text, never mutated by timestamp removal
  visible: boolean;
  locked: boolean;
  /** Offset (canvas px) from the edge selected by hAlign (left/right edge, or centre). */
  x: number;
  /** Offset (canvas px) from the edge selected by vAlign (top/bottom edge, or centre). */
  y: number;
  hAlign: HAlign;
  vAlign: VAlign;
  lineSpacing: number; // extra px added between lines
  maxWidth: number; // 0 = no wrapping
  removeTimestamp: boolean;
  meDetect: boolean; // lines starting with "*" are /me lines (marker hidden, meColor applied)
  styles: Record<Mode, TextStyle>;
}

export interface CanvasConfig {
  width: number;
  height: number;
  fitMode: FitMode;
  lockAspect: boolean;
  aspectRatio: number; // width / height used while lockAspect is on
  bgColor: string;
  transparent: boolean;
  imageOffsetX: number;
  imageOffsetY: number;
}

export interface BackgroundLayer {
  visible: boolean;
  locked: boolean;
}

export interface ExportSettings {
  format: ExportFormat;
  quality: number; // 0.1..1 (jpeg / webp)
  fileName: string; // "" = default SSRP_Screenshot_[Date]_[Time]
}

export interface Project {
  version: 1;
  name: string;
  mode: Mode;
  canvas: CanvasConfig;
  background: BackgroundLayer;
  /** z-order, index 0 is drawn first (below). The background image is always below all of these. */
  layers: TextLayer[];
  export: ExportSettings;
  /** Canvas height the current font sizes / offsets were designed for. */
  layoutRefHeight: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Segment {
  text: string;
  color: string;
}

export const BACKGROUND_ID = "background";
export const MAX_CANVAS = 8192;
export const MIN_CANVAS = 16;
