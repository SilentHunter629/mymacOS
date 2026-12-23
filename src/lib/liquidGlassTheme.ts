export interface GlassTintPreset {
  id: string;
  label: string;
  rgb: string;
  swatch: string;
}

/**
 * Curated architectural Apple-grade Liquid Glass tints (anodized Titanium / Tahoe palette).
 * Restrained, desaturated glass pigments — never harsh neon paint.
 */
export const GLASS_TINT_PRESETS: GlassTintPreset[] = [
  { id: 'clear', label: 'Clear', rgb: '245, 248, 255', swatch: 'linear-gradient(145deg,#ffffff,#d8dee9)' },
  { id: 'graphite', label: 'Graphite', rgb: '42, 46, 56', swatch: 'linear-gradient(145deg,#5a6070,#262a34)' },
  { id: 'midnight', label: 'Midnight', rgb: '22, 34, 58', swatch: 'linear-gradient(145deg,#2c4168,#121c33)' },
  { id: 'pacific', label: 'Pacific', rgb: '56, 98, 128', swatch: 'linear-gradient(145deg,#5f8fb0,#2d5470)' },
  { id: 'sage', label: 'Sage', rgb: '64, 102, 92', swatch: 'linear-gradient(145deg,#6f9c8f,#35574e)' },
  { id: 'starlight', label: 'Starlight', rgb: '198, 186, 168', swatch: 'linear-gradient(145deg,#e5dac9,#a69984)' },
  { id: 'plum', label: 'Plum Dusk', rgb: '84, 58, 96', swatch: 'linear-gradient(145deg,#7c5a8c,#412c4d)' },
];

export function hexToRgbString(hex: string): string | null {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `${r}, ${g}, ${b}`;
}

export function resolveTintRgb(tint: string): string {
  const preset = GLASS_TINT_PRESETS.find((p) => p.id === tint);
  if (preset) return preset.rgb;
  return hexToRgbString(tint) ?? '245, 248, 255';
}

export function applyLiquidGlassVars(
  tint: string,
  clarity: number,
  mode: 'dark' | 'light'
): void {
  const root = document.documentElement;
  const rgb = resolveTintRgb(tint);
  const isClear = tint === 'clear';
  const c = Math.max(25, Math.min(100, clarity));

  // Keep glass optically refined: crisp neutral smoked/clear layer + subtle restrained pigment
  const tintAlpha = isClear
    ? mode === 'light'
      ? 0.22 - (c - 25) * 0.0014
      : 0.08 - (c - 25) * 0.0004
    : mode === 'light'
    ? 0.24 - (c - 25) * 0.0014
    : 0.26 - (c - 25) * 0.0015;

  const baseAlpha =
    mode === 'light'
      ? 0.56 - (c - 25) * 0.0024
      : 0.44 - (c - 25) * 0.0022;

  const blurPx = Math.round(22 + (100 - c) * 0.34);

  root.style.setProperty('--lg-tint-rgb', rgb);
  root.style.setProperty('--lg-tint-alpha', Math.max(0.03, tintAlpha).toFixed(3));
  root.style.setProperty('--lg-base-alpha', Math.max(0.18, baseAlpha).toFixed(3));
  root.style.setProperty('--lg-blur', `${blurPx}px`);
}
