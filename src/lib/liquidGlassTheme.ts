export interface GlassTintPreset {
  id: string;
  label: string;
  rgb: string;
  swatch: string;
}

export const GLASS_TINT_PRESETS: GlassTintPreset[] = [
  { id: 'clear', label: 'Clear Crystal', rgb: '255, 255, 255', swatch: 'linear-gradient(135deg,#ffffff,#cbd5e1)' },
  { id: 'glacier', label: 'Glacier Blue', rgb: '56, 189, 248', swatch: 'linear-gradient(135deg,#7dd3fc,#0284c7)' },
  { id: 'emerald', label: 'Sea Glass', rgb: '52, 211, 153', swatch: 'linear-gradient(135deg,#6ee7b7,#059669)' },
  { id: 'amethyst', label: 'Amethyst', rgb: '167, 139, 250', swatch: 'linear-gradient(135deg,#c4b5fd,#7c3aed)' },
  { id: 'rose', label: 'Rose Quartz', rgb: '251, 113, 133', swatch: 'linear-gradient(135deg,#fda4af,#e11d48)' },
  { id: 'amber', label: 'Champagne', rgb: '251, 191, 36', swatch: 'linear-gradient(135deg,#fde68a,#d97706)' },
  { id: 'obsidian', label: 'Smoked Glass', rgb: '15, 23, 42', swatch: 'linear-gradient(135deg,#334155,#0f172a)' },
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
  return hexToRgbString(tint) ?? '255, 255, 255';
}

export function applyLiquidGlassVars(
  tint: string,
  clarity: number,
  mode: 'dark' | 'light'
): void {
  const root = document.documentElement;
  const rgb = resolveTintRgb(tint);
  const isClear = tint === 'clear';
  // Higher clarity = more transparent crystal refraction; lower clarity = frostier glass
  const c = Math.max(20, Math.min(100, clarity));
  const tintAlpha = isClear
    ? mode === 'light'
      ? 0.24 - (c - 20) * 0.0014
      : 0.1 - (c - 20) * 0.0005
    : mode === 'light'
    ? 0.28 - (c - 20) * 0.0016
    : 0.26 - (c - 20) * 0.0015;
  const blurPx = Math.round(14 + (100 - c) * 0.34);

  root.style.setProperty('--lg-tint-rgb', rgb);
  root.style.setProperty('--lg-tint-alpha', Math.max(0.05, tintAlpha).toFixed(3));
  root.style.setProperty('--lg-blur', `${blurPx}px`);
}
