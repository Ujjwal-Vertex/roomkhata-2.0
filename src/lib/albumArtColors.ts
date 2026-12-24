/**
 * Extracts vibrant harmonious accent colors from song artwork for live app glow sync.
 * Uses offscreen canvas sampling with CORS/timeout fallback to deterministic title-hash
 * palettes and ambient preset themes.
 */

export interface AlbumPalette {
  primary: string;
  secondary: string;
  accent: string;
  rgb1: string;
  rgb2: string;
  rgb3: string;
  isDefault?: boolean;
}

export const DEFAULT_ALBUM_PALETTE: AlbumPalette = {
  primary: '#10B981',
  secondary: '#06B6D4',
  accent: '#EC4899',
  rgb1: '16, 185, 129',
  rgb2: '6, 182, 212',
  rgb3: '236, 72, 153',
  isDefault: true,
};

const AMBIENT_PALETTES: Record<string, AlbumPalette> = {
  rain_lofi: makePaletteFromHex('#38BDF8', '#6366F1', '#14B8A6'),
  midnight_drone: makePaletteFromHex('#8B5CF6', '#EC4899', '#38BDF8'),
  ocean_breeze: makePaletteFromHex('#06B6D4', '#10B981', '#3B82F6'),
  forest_focus: makePaletteFromHex('#10B981', '#84CC16', '#06B6D4'),
  cafe_warmth: makePaletteFromHex('#F59E0B', '#F97316', '#EC4899'),
};

const HARMONIOUS_SEEDS: Array<[string, string, string]> = [
  ['#10B981', '#06B6D4', '#6366F1'],
  ['#EC4899', '#8B5CF6', '#06B6D4'],
  ['#F59E0B', '#EF4444', '#8B5CF6'],
  ['#3B82F6', '#06B6D4', '#10B981'],
  ['#A855F7', '#EC4899', '#F59E0B'],
  ['#14B8A6', '#0EA5E9', '#A855F7'],
  ['#F97316', '#EC4899', '#6366F1'],
  ['#22C55E', '#14B8A6', '#F59E0B'],
];

const SYNC_STORAGE_KEY = 'rk_album_color_sync_v1';
const paletteCache = new Map<string, AlbumPalette>();

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function rgbToHex(r: number, g: number, b: number): string {
  const h = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`.toUpperCase();
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [16, 185, 129];
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

function makePaletteFromHex(p: string, s: string, a: string): AlbumPalette {
  const [r1, g1, b1] = hexToRgb(p);
  const [r2, g2, b2] = hexToRgb(s);
  const [r3, g3, b3] = hexToRgb(a);
  return {
    primary: p,
    secondary: s,
    accent: a,
    rgb1: `${r1}, ${g1}, ${b1}`,
    rgb2: `${r2}, ${g2}, ${b2}`,
    rgb3: `${r3}, ${g3}, ${b3}`,
    isDefault: false,
  };
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h /= 6;
  }
  return [h * 360, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hn = ((h % 360) + 360) % 360 / 360;
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, hn + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, hn) * 255),
    Math.round(hue2rgb(p, q, hn - 1 / 3) * 255),
  ];
}

function boostColor(r: number, g: number, b: number): [number, number, number] {
  const [h, s, l] = rgbToHsl(r, g, b);
  return hslToRgb(h, clamp(Math.max(s, 0.72), 0.65, 0.92), clamp(l, 0.48, 0.62));
}

function hashTitlePalette(seedText: string): AlbumPalette {
  let hash = 0;
  const str = (seedText || 'roomkhata').toLowerCase();
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  const [p, s, a] = HARMONIOUS_SEEDS[hash % HARMONIOUS_SEEDS.length];
  return makePaletteFromHex(p, s, a);
}

export function getSavedAlbumColorSync(): boolean {
  try {
    const raw = window.localStorage.getItem(SYNC_STORAGE_KEY);
    if (raw === null) return true;
    return raw === '1';
  } catch {
    return true;
  }
}

export function saveAlbumColorSync(enabled: boolean): void {
  try {
    window.localStorage.setItem(SYNC_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
}

export function getInstantTrackPalette(track?: {
  title?: string;
  artist?: string;
  artworkUrl?: string;
  source?: string;
  ambientPresetId?: string;
} | null): AlbumPalette {
  if (!track) return DEFAULT_ALBUM_PALETTE;
  if (track.source === 'ambient' && track.ambientPresetId && AMBIENT_PALETTES[track.ambientPresetId]) {
    return AMBIENT_PALETTES[track.ambientPresetId];
  }
  if (track.artworkUrl) {
    const cached = paletteCache.get(track.artworkUrl);
    if (cached) return cached;
  }
  return hashTitlePalette(`${track.title || ''} ${track.artist || ''}`);
}

export async function extractAlbumPalette(track?: {
  title?: string;
  artist?: string;
  artworkUrl?: string;
  source?: string;
  ambientPresetId?: string;
} | null): Promise<AlbumPalette> {
  if (!track) return DEFAULT_ALBUM_PALETTE;
  if (track.source === 'ambient' && track.ambientPresetId && AMBIENT_PALETTES[track.ambientPresetId]) {
    return AMBIENT_PALETTES[track.ambientPresetId];
  }
  const url = track.artworkUrl?.trim();
  const fallback = hashTitlePalette(`${track.title || ''} ${track.artist || ''}`);
  if (!url || typeof document === 'undefined') {
    return fallback;
  }
  const cached = paletteCache.get(url);
  if (cached) return cached;

  return new Promise<AlbumPalette>((resolve) => {
    let settled = false;
    const finish = (palette: AlbumPalette, cacheIt: boolean) => {
      if (settled) return;
      settled = true;
      if (cacheIt) paletteCache.set(url, palette);
      resolve(palette);
    };

    const timer = window.setTimeout(() => finish(fallback, false), 2600);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';

    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const size = 28;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          finish(fallback, false);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        const buckets = Array.from({ length: 12 }, () => ({
          weight: 0,
          rSum: 0,
          gSum: 0,
          bSum: 0,
        }));

        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3];
          if (a < 180) continue;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const [h, s, l] = rgbToHsl(r, g, b);
          if (l < 0.08 || l > 0.94) continue;
          const vibrancy = (0.25 + s * 1.6) * (1 - Math.abs(l - 0.52) * 1.3);
          const idx = Math.floor(((h % 360) + 360) % 360 / 30) % 12;
          const bucket = buckets[idx];
          const w = Math.max(0.05, vibrancy);
          bucket.weight += w;
          bucket.rSum += r * w;
          bucket.gSum += g * w;
          bucket.bSum += b * w;
        }

        const ranked = buckets
          .map((b, idx) => ({ ...b, idx }))
          .filter((b) => b.weight > 0)
          .sort((a, b) => b.weight - a.weight);

        if (ranked.length === 0) {
          finish(fallback, true);
          return;
        }

        const pickDistinct = (chosen: number[]): (typeof ranked)[number] | null => {
          for (const cand of ranked) {
            const tooClose = chosen.some((cIdx) => {
              const diff = Math.abs(cand.idx - cIdx);
              return Math.min(diff, 12 - diff) < 2;
            });
            if (!tooClose) return cand;
          }
          return null;
        };

        const b1 = ranked[0];
        const c1 = boostColor(b1.rSum / b1.weight, b1.gSum / b1.weight, b1.bSum / b1.weight);
        const [h1] = rgbToHsl(c1[0], c1[1], c1[2]);

        const b2 = pickDistinct([b1.idx]);
        const c2 = b2
          ? boostColor(b2.rSum / b2.weight, b2.gSum / b2.weight, b2.bSum / b2.weight)
          : hslToRgb(h1 + 52, 0.82, 0.56);

        const b3 = pickDistinct(b2 ? [b1.idx, b2.idx] : [b1.idx]);
        const c3 = b3
          ? boostColor(b3.rSum / b3.weight, b3.gSum / b3.weight, b3.bSum / b3.weight)
          : hslToRgb(h1 + 145, 0.78, 0.58);

        finish(
          {
            primary: rgbToHex(c1[0], c1[1], c1[2]),
            secondary: rgbToHex(c2[0], c2[1], c2[2]),
            accent: rgbToHex(c3[0], c3[1], c3[2]),
            rgb1: `${c1[0]}, ${c1[1]}, ${c1[2]}`,
            rgb2: `${c2[0]}, ${c2[1]}, ${c2[2]}`,
            rgb3: `${c3[0]}, ${c3[1]}, ${c3[2]}`,
            isDefault: false,
          },
          true
        );
      } catch {
        finish(fallback, true);
      }
    };

    img.onerror = () => {
      window.clearTimeout(timer);
      finish(fallback, false);
    };

    img.src = url;
  });
}
