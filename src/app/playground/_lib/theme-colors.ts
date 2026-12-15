export type RGB = { r: number; g: number; b: number; a: number };

export type ThemeColors = {
  canvas: RGB;
  surface: RGB;
  raised: RGB;
  fg: RGB;
  secondary: RGB;
  muted: RGB;
  border: RGB;
  borderStrong: RGB;
  accent: RGB;
  gold: RGB;
  /** True when the page canvas color is dark. */
  isDark: boolean;
  fontMono: string;
  fontSans: string;
  fontDisplay: string;
};

const FALLBACK: RGB = { r: 128, g: 128, b: 128, a: 1 };

export function parseColor(input: string): RGB {
  const value = input.trim();

  if (value.startsWith('#')) {
    let hex = value.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      hex = hex
        .split('')
        .map((char) => char + char)
        .join('');
    }
    const n = Number.parseInt(hex.slice(0, 6), 16);
    if (Number.isNaN(n)) return FALLBACK;
    return {
      r: (n >> 16) & 255,
      g: (n >> 8) & 255,
      b: n & 255,
      a: hex.length === 8 ? Number.parseInt(hex.slice(6, 8), 16) / 255 : 1,
    };
  }

  const match = value.match(/rgba?\(([^)]+)\)/);
  if (match) {
    const parts = match[1]
      .split(/[\s,/]+/)
      .filter(Boolean)
      .map((part) => Number.parseFloat(part));
    return { r: parts[0] ?? 128, g: parts[1] ?? 128, b: parts[2] ?? 128, a: parts[3] ?? 1 };
  }

  return FALLBACK;
}

/** CSS color string, multiplying the color's own alpha by `alpha`. */
export function rgba(color: RGB, alpha = 1) {
  return `rgba(${color.r}, ${color.g}, ${color.b}, ${color.a * alpha})`;
}

export function mixColor(a: RGB, b: RGB, t: number): RGB {
  return {
    r: Math.round(a.r + (b.r - a.r) * t),
    g: Math.round(a.g + (b.g - a.g) * t),
    b: Math.round(a.b + (b.b - a.b) * t),
    a: a.a + (b.a - a.a) * t,
  };
}

/** Flatten a translucent color onto an opaque backdrop. */
export function flatten(color: RGB, backdrop: RGB): RGB {
  return { ...mixColor(backdrop, { ...color, a: 1 }, color.a), a: 1 };
}

export function readThemeColors(element: Element): ThemeColors {
  const style = getComputedStyle(element);
  const read = (name: string) => style.getPropertyValue(name).trim();
  const color = (name: string) => parseColor(read(name));

  const canvas = color('--color-canvas');
  const luminance = (0.2126 * canvas.r + 0.7152 * canvas.g + 0.0722 * canvas.b) / 255;

  return {
    canvas,
    surface: color('--color-surface'),
    raised: color('--color-surface-raised'),
    fg: color('--color-text-primary'),
    secondary: color('--color-text-secondary'),
    muted: color('--color-text-muted'),
    border: color('--color-border'),
    borderStrong: color('--color-border-strong'),
    accent: color('--color-accent'),
    gold: color('--color-gold-accent'),
    isDark: luminance < 0.5,
    fontMono: read('--font-mono') || 'ui-monospace, monospace',
    fontSans: read('--font-body') || 'system-ui, sans-serif',
    fontDisplay: read('--font-display') || 'serif',
  };
}
