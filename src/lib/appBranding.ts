export type AppLogoPresetId =
  | 'forest-ledger'
  | 'sapphire-vault'
  | 'obsidian-gold'
  | 'crimson-ruby'
  | 'custom';

export type AppAccentTheme = 'emerald' | 'sapphire' | 'indigo' | 'amber' | 'rose';

export const DEFAULT_APP_ICON_URL = '/rk-icon-512-v3.png';
export const DEFAULT_APP_ICON_SMALL_URL = '/rk-icon-192-v3.png';

function svgToDataUri(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`;
}

export interface AppLogoPresetOption {
  id: Exclude<AppLogoPresetId, 'custom'>;
  name: string;
  subtitle: string;
  previewBg: string;
  url: string;
}

export const APP_LOGO_PRESETS: AppLogoPresetOption[] = [
  {
    id: 'forest-ledger',
    name: 'Forest Ledger (Default)',
    subtitle: '3D Pine Emerald & Mint Bookmark',
    previewBg: '#09241B',
    url: DEFAULT_APP_ICON_URL,
  },
  {
    id: 'sapphire-vault',
    name: 'Sapphire Vault',
    subtitle: 'Royal Ocean Glass & Ledger House',
    previewBg: '#091A36',
    url: svgToDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
        <defs>
          <radialGradient id="sb" cx="30%" cy="24%" r="85%">
            <stop offset="0%" stop-color="#1E4B94"/>
            <stop offset="55%" stop-color="#0D2754"/>
            <stop offset="100%" stop-color="#061229"/>
          </radialGradient>
          <linearGradient id="sg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#FFFFFF"/>
            <stop offset="100%" stop-color="#D7E8FF"/>
          </linearGradient>
          <linearGradient id="sa" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#56CCF2"/>
            <stop offset="100%" stop-color="#2F80ED"/>
          </linearGradient>
        </defs>
        <rect width="512" height="512" rx="112" fill="url(#sb)"/>
        <path d="M98 228 L256 112 L344 176 L344 140 L378 140 L378 201 L414 228 L392 256 L256 154 L120 256 Z" fill="url(#sg)"/>
        <path d="M148 238 C192 212 232 222 250 242 L250 374 C224 358 186 356 148 372 Z" fill="url(#sg)"/>
        <path d="M364 238 C320 212 280 222 262 242 L262 374 C288 358 326 356 364 372 Z" fill="url(#sg)"/>
        <path d="M134 252 L134 388 L234 388 Q256 406 278 388 L378 388 L378 252" fill="none" stroke="#68D8FF" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M294 206 L340 206 L340 298 L317 280 L294 298 Z" fill="url(#sa)"/>
      </svg>
    `),
  },
  {
    id: 'obsidian-gold',
    name: 'Obsidian Gold',
    subtitle: 'Executive Matte Onyx & Champagne',
    previewBg: '#121216',
    url: svgToDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
        <defs>
          <radialGradient id="ob" cx="28%" cy="22%" r="85%">
            <stop offset="0%" stop-color="#2A2B33"/>
            <stop offset="60%" stop-color="#14151A"/>
            <stop offset="100%" stop-color="#09090C"/>
          </radialGradient>
          <linearGradient id="og" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#FFF2CC"/>
            <stop offset="50%" stop-color="#F5C451"/>
            <stop offset="100%" stop-color="#D4952A"/>
          </linearGradient>
        </defs>
        <rect width="512" height="512" rx="112" fill="url(#ob)"/>
        <path d="M98 228 L256 112 L344 176 L344 140 L378 140 L378 201 L414 228 L392 256 L256 154 L120 256 Z" fill="#F8FAFC"/>
        <path d="M148 238 C192 212 232 222 250 242 L250 374 C224 358 186 356 148 372 Z" fill="#F8FAFC"/>
        <path d="M364 238 C320 212 280 222 262 242 L262 374 C288 358 326 356 364 372 Z" fill="#F8FAFC"/>
        <path d="M134 252 L134 388 L234 388 Q256 406 278 388 L378 388 L378 252" fill="none" stroke="url(#og)" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M294 206 L340 206 L340 298 L317 280 L294 298 Z" fill="url(#og)"/>
      </svg>
    `),
  },
  {
    id: 'crimson-ruby',
    name: 'Ruby Horizon',
    subtitle: 'Deep Plum & Coral Ledger',
    previewBg: '#240B1A',
    url: svgToDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
        <defs>
          <radialGradient id="rb" cx="30%" cy="22%" r="85%">
            <stop offset="0%" stop-color="#6B1D45"/>
            <stop offset="55%" stop-color="#350E24"/>
            <stop offset="100%" stop-color="#190611"/>
          </radialGradient>
          <linearGradient id="ra" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#FF8DA1"/>
            <stop offset="100%" stop-color="#F43F5E"/>
          </linearGradient>
        </defs>
        <rect width="512" height="512" rx="112" fill="url(#rb)"/>
        <path d="M98 228 L256 112 L344 176 L344 140 L378 140 L378 201 L414 228 L392 256 L256 154 L120 256 Z" fill="#FFF7F8"/>
        <path d="M148 238 C192 212 232 222 250 242 L250 374 C224 358 186 356 148 372 Z" fill="#FFF7F8"/>
        <path d="M364 238 C320 212 280 222 262 242 L262 374 C288 358 326 356 364 372 Z" fill="#FFF7F8"/>
        <path d="M134 252 L134 388 L234 388 Q256 406 278 388 L378 388 L378 252" fill="none" stroke="#FDA4AF" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M294 206 L340 206 L340 298 L317 280 L294 298 Z" fill="url(#ra)"/>
      </svg>
    `),
  },
];

export function resolveLogoUrl(logoUrl?: string, logoPreset?: AppLogoPresetId): string {
  if (logoPreset === 'custom' && logoUrl && logoUrl.trim()) {
    return logoUrl.trim();
  }
  if (logoPreset && logoPreset !== 'custom') {
    const preset = APP_LOGO_PRESETS.find((p) => p.id === logoPreset);
    if (preset) return preset.url;
  }
  if (logoUrl && logoUrl.trim()) {
    return logoUrl.trim();
  }
  return DEFAULT_APP_ICON_URL;
}

/**
 * Compresses an uploaded image file into a crisp square icon (up to 320x320)
 * under ~150KB so Firestore real-time config documents remain fast and lightweight.
 */
export async function compressAppLogoFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a PNG, JPG, WebP, or SVG image file.');
  }

  // Small SVG files can be encoded directly
  if (file.type === 'image/svg+xml' && file.size <= 80 * 1024) {
    const text = await file.text();
    return svgToDataUri(text);
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected logo file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode image file.'));
    el.src = dataUrl;
  });

  const TARGET_SIZE = 320;
  const canvas = document.createElement('canvas');
  canvas.width = TARGET_SIZE;
  canvas.height = TARGET_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable.');

  // Cover-crop cleanly to center square while keeping transparency
  const minSide = Math.min(img.width, img.height);
  const sx = (img.width - minSide) / 2;
  const sy = (img.height - minSide) / 2;
  ctx.clearRect(0, 0, TARGET_SIZE, TARGET_SIZE);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, TARGET_SIZE, TARGET_SIZE);

  // Try crisp PNG first if reasonable size, otherwise fallback to WebP / JPEG
  const pngOut = canvas.toDataURL('image/png');
  if (pngOut.length <= 185000) {
    return pngOut;
  }

  const webpOut = canvas.toDataURL('image/webp', 0.88);
  if (webpOut.length <= 185000) {
    return webpOut;
  }

  return canvas.toDataURL('image/jpeg', 0.85);
}

/**
 * Syncs browser document title and favicon tags dynamically when Admin updates branding.
 */
export function applyBrowserBranding(appName: string, logoUrl: string): void {
  if (typeof document === 'undefined') return;

  const rawName = appName.trim();
  const cleanName = !rawName || /^(room\s*khata)(\s*2\.0)?$/i.test(rawName)
    ? 'RoomKhata'
    : rawName.replace(/\s+2\.0$/i, '');
  document.title = `${cleanName} — Smart Living. Smarter Management.`;

  const resolvedIcon = logoUrl || DEFAULT_APP_ICON_SMALL_URL;
  const iconSelectors = [
    'link[rel="icon"][type="image/png"]',
    'link[rel="shortcut icon"]',
    'link[rel="apple-touch-icon"]',
  ];

  iconSelectors.forEach((selector) => {
    const links = document.querySelectorAll<HTMLLinkElement>(selector);
    links.forEach((link) => {
      link.href = resolvedIcon;
    });
  });
}
