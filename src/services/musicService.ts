import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  auth,
  buildFirestoreErrorInfo,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { Capacitor } from '@capacitor/core';
import { sanitizeForFirestore } from '../lib/cleanData';
import { fetchNativeSpotifyPage } from '../lib/appPermissions';
import { MusicTrack } from '../types';
import {
  fetchGetWithApiFallback,
  isHtmlFallbackResponse,
  isNativeOrBundledShell,
} from './apiBase';

export interface AmbientPresetSpec {
  id: string;
  title: string;
  artist: string;
  album: string;
  durationSec: number;
  baseFreq: number;
  chordRatios: number[];
  noiseMix: number;
  pulseHz: number;
  gradient: string;
}

export const BUILTIN_AMBIENT_TRACKS: MusicTrack[] = [
  {
    id: 'ambient_rain_lofi',
    title: 'Midnight Room Rain & Warm Pad',
    artist: 'RoomKhata Ambient Studio',
    album: 'Zero-Buffer Offline Mix',
    ambientPresetId: 'rain_lofi',
    durationSec: 1800,
    source: 'ambient',
  },
  {
    id: 'ambient_study_binaural',
    title: 'Deep Focus Alpha Drift (432 Hz)',
    artist: 'RoomKhata Focus Lab',
    album: 'Study & Exam Flow',
    ambientPresetId: 'alpha_focus',
    durationSec: 1800,
    source: 'ambient',
  },
  {
    id: 'ambient_hostel_sunset',
    title: 'Hostel Rooftop Lo-Fi Drone',
    artist: 'RoomKhata Chill Collective',
    album: 'Evening Chai Vibes',
    ambientPresetId: 'rooftop_chill',
    durationSec: 1800,
    source: 'ambient',
  },
  {
    id: 'ambient_sleep_pink',
    title: 'Gentle Sleep Pink Whisper',
    artist: 'RoomKhata Night Calm',
    album: 'Deep Sleep Shield',
    ambientPresetId: 'sleep_calm',
    durationSec: 1800,
    source: 'ambient',
  },
];

export const AMBIENT_PRESETS: Record<string, AmbientPresetSpec> = {
  rain_lofi: {
    id: 'rain_lofi',
    title: 'Midnight Room Rain & Warm Pad',
    artist: 'RoomKhata Ambient Studio',
    album: 'Zero-Buffer Offline Mix',
    durationSec: 1800,
    baseFreq: 130.81, // C3
    chordRatios: [1, 1.25, 1.5, 1.875],
    noiseMix: 0.14,
    pulseHz: 0.18,
    gradient: 'linear-gradient(135deg, #0ea5e9 0%, #312e81 55%, #10b981 100%)',
  },
  alpha_focus: {
    id: 'alpha_focus',
    title: 'Deep Focus Alpha Drift (432 Hz)',
    artist: 'RoomKhata Focus Lab',
    album: 'Study & Exam Flow',
    durationSec: 1800,
    baseFreq: 144,
    chordRatios: [1, 1.5, 2, 2.5],
    noiseMix: 0.04,
    pulseHz: 0.12,
    gradient: 'linear-gradient(135deg, #6366f1 0%, #0f172a 60%, #06b6d4 100%)',
  },
  rooftop_chill: {
    id: 'rooftop_chill',
    title: 'Hostel Rooftop Lo-Fi Drone',
    artist: 'RoomKhata Chill Collective',
    album: 'Evening Chai Vibes',
    durationSec: 1800,
    baseFreq: 146.83, // D3
    chordRatios: [1, 1.189, 1.498, 1.782],
    noiseMix: 0.08,
    pulseHz: 0.24,
    gradient: 'linear-gradient(135deg, #f97316 0%, #be185d 55%, #4f46e5 100%)',
  },
  sleep_calm: {
    id: 'sleep_calm',
    title: 'Gentle Sleep Pink Whisper',
    artist: 'RoomKhata Night Calm',
    album: 'Deep Sleep Shield',
    durationSec: 1800,
    baseFreq: 110, // A2
    chordRatios: [1, 1.5, 2],
    noiseMix: 0.22,
    pulseHz: 0.08,
    gradient: 'linear-gradient(135deg, #064e3b 0%, #0f172a 65%, #34d399 100%)',
  },
};

export class AmbientSynthEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private oscNodes: OscillatorNode[] = [];
  private noiseNode: AudioBufferSourceNode | null = null;
  private lfoNode: OscillatorNode | null = null;
  private playing = false;
  private currentVolume = 0.72;

  start(presetId: string, volume = 0.72) {
    this.stop();
    this.currentVolume = volume;
    const spec = AMBIENT_PRESETS[presetId] || AMBIENT_PRESETS.rain_lofi;

    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    void ctx.resume().catch(() => {});

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(Math.max(0.02, volume * 0.28), ctx.currentTime + 1.2);

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 820;
    lowpass.Q.value = 0.7;

    lowpass.connect(master);
    master.connect(ctx.destination);

    // Warm polyphonic chord pad oscillators
    spec.chordRatios.forEach((ratio, idx) => {
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = spec.baseFreq * ratio;
      osc.detune.value = (idx - 1.5) * 4.5;
      oscGain.gain.value = 0.14 / spec.chordRatios.length;
      osc.connect(oscGain);
      oscGain.connect(lowpass);
      osc.start();
      this.oscNodes.push(osc);
    });

    // Subtle filter breath LFO
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = spec.pulseHz;
    lfoGain.gain.value = 260;
    lfo.connect(lfoGain);
    lfoGain.connect(lowpass.frequency);
    lfo.start();
    this.lfoNode = lfo;

    // Gentle filtered rain/vinyl noise bed
    if (spec.noiseMix > 0) {
      const bufferSize = ctx.sampleRate * 3;
      const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2) * 0.18;
      }
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.value = 650;
      noiseFilter.Q.value = 0.5;

      const noiseGain = ctx.createGain();
      noiseGain.gain.value = spec.noiseMix;

      noiseSrc.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(master);
      noiseSrc.start();
      this.noiseNode = noiseSrc;
    }

    this.ctx = ctx;
    this.masterGain = master;
    this.playing = true;
  }

  setVolume(volume: number) {
    this.currentVolume = volume;
    if (this.ctx && this.masterGain && this.playing) {
      const target = Math.max(0.001, volume * 0.28);
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.12);
    }
  }

  stop() {
    this.playing = false;
    this.oscNodes.forEach((o) => {
      try {
        o.stop();
        o.disconnect();
      } catch {
        // ignore
      }
    });
    this.oscNodes = [];
    if (this.lfoNode) {
      try {
        this.lfoNode.stop();
        this.lfoNode.disconnect();
      } catch {
        // ignore
      }
      this.lfoNode = null;
    }
    if (this.noiseNode) {
      try {
        this.noiseNode.stop();
        this.noiseNode.disconnect();
      } catch {
        // ignore
      }
      this.noiseNode = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
  }
}

export type SpotifyItemKind = 'track' | 'playlist' | 'album' | 'episode';

export interface ParsedSpotifyRef {
  kind: SpotifyItemKind;
  id: string;
  embedUrl: string;
  canonicalUrl: string;
}

export interface SpotifyImportedTrack {
  id: string;
  spotifyUri: string;
  title: string;
  artist: string;
  durationSec: number;
  previewUrl?: string;
  artworkUrl?: string;
}

export interface SpotifyCollection {
  kind: SpotifyItemKind;
  id: string;
  title: string;
  subtitle: string;
  artworkUrl: string;
  embedUrl: string;
  canonicalUrl: string;
  tracks: SpotifyImportedTrack[];
  note?: string;
}

const SPOTIFY_ID_RE = /^[A-Za-z0-9]{10,40}$/;
const SPOTIFY_KINDS = new Set<SpotifyItemKind>(['track', 'playlist', 'album', 'episode']);
const SPOTIFY_SHORT_HOSTS = new Set(['spotify.link', 'spoti.fi']);
const SPOTIFY_WEB_HOSTS = new Set(['open.spotify.com', 'play.spotify.com']);

function normalizeSpotifySpace(raw: unknown): string {
  return String(raw || '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildParsedSpotifyRef(kind: SpotifyItemKind, id: string): ParsedSpotifyRef {
  return {
    kind,
    id,
    embedUrl: `https://open.spotify.com/embed/${kind}/${id}?utm_source=generator&theme=0`,
    canonicalUrl: `https://open.spotify.com/${kind}/${id}`,
  };
}

function parseSpotifyUrlToken(
  candidate: string
): { parsed?: ParsedSpotifyRef; shortUrl?: string } | null {
  try {
    const u = new URL(candidate);
    const host = u.hostname.toLowerCase();
    if (
      (u.protocol !== 'https:' && u.protocol !== 'http:') ||
      u.username ||
      u.password ||
      u.port
    ) {
      return null;
    }

    if (SPOTIFY_SHORT_HOSTS.has(host)) {
      const cleanPath = u.pathname.replace(/\/+$/, '');
      if (!cleanPath || cleanPath === '/') return null;
      return { shortUrl: `https://${host}${u.pathname}${u.search}` };
    }

    if (!SPOTIFY_WEB_HOSTS.has(host)) return null;

    let parts = u.pathname.split('/').filter(Boolean);
    while (
      parts.length > 0 &&
      (parts[0].toLowerCase().startsWith('intl-') || parts[0].toLowerCase() === 'embed')
    ) {
      parts = parts.slice(1);
    }
    if (parts[0]?.toLowerCase() === 'user' && parts.length >= 4) {
      parts = parts.slice(2);
    }
    if (parts.length >= 2) {
      const kind = parts[0].toLowerCase() as SpotifyItemKind;
      const id = parts[1];
      if (SPOTIFY_KINDS.has(kind) && SPOTIFY_ID_RE.test(id)) {
        return { parsed: buildParsedSpotifyRef(kind, id) };
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function parseSpotifyInput(
  raw: string,
  maxLen = 1000
): { parsed?: ParsedSpotifyRef; shortUrl?: string } | null {
  const input = String(raw || '').trim();
  if (!input || input.length > maxLen) return null;

  const tokens = input.split(/[\s"'<>()[\]]+/).filter(Boolean);
  for (const rawTok of tokens) {
    const tok = rawTok.replace(/^[.,!?;:]+|[.,!?;:]+$/g, '');
    if (!tok) continue;

    // 1. spotify: URI (e.g. spotify:playlist:<id> or spotify:user:<name>:playlist:<id>)
    if (/^spotify:/i.test(tok)) {
      const uriMatch = tok.match(
        /^spotify:(?:user:[^:\s]+:)?(track|playlist|album|episode):([A-Za-z0-9]{10,40})$/i
      );
      if (uriMatch) {
        const kind = uriMatch[1].toLowerCase() as SpotifyItemKind;
        const id = uriMatch[2];
        if (SPOTIFY_KINDS.has(kind) && SPOTIFY_ID_RE.test(id)) {
          return { parsed: buildParsedSpotifyRef(kind, id) };
        }
      }
      continue;
    }

    // 2. Full URL with explicit scheme — validate exact hostname without substring matching
    if (tok.includes('://')) {
      const matched = parseSpotifyUrlToken(tok);
      if (matched) return matched;
      continue;
    }

    // 3. Bare allowlisted Spotify domain without scheme
    if (/^(?:open\.spotify\.com|play\.spotify\.com|spotify\.link|spoti\.fi)\//i.test(tok)) {
      const matched = parseSpotifyUrlToken(`https://${tok}`);
      if (matched) return matched;
    }
  }
  return null;
}

export function looksLikeSpotifyInput(raw: string): boolean {
  return Boolean(parseSpotifyInput(raw));
}

export function toSpotifyEmbedUrl(rawUrl: string): string | null {
  return parseSpotifyInput(rawUrl)?.parsed?.embedUrl || null;
}

function pickSafeHttpsUrl(candidates: unknown[]): string {
  for (const c of candidates) {
    if (typeof c === 'string' && c.startsWith('https://')) {
      return c;
    }
  }
  return '';
}

export function parseSpotifyEmbedHtml(
  html: string,
  ref: ParsedSpotifyRef
): SpotifyCollection | null {
  if (!html) return null;
  const match = html.match(/<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i);
  if (!match || !match[1]) return null;

  try {
    const data = JSON.parse(match[1]) as {
      props?: { pageProps?: { state?: { data?: { entity?: Record<string, any> } } } };
    };
    const entity = data?.props?.pageProps?.state?.data?.entity;
    if (!entity || typeof entity !== 'object') return null;

    const entityTitle = normalizeSpotifySpace(entity.name || entity.title || 'Spotify');
    const entityArtists = Array.isArray(entity.artists)
      ? entity.artists
          .map((a: { name?: string }) => normalizeSpotifySpace(a?.name))
          .filter(Boolean)
          .join(', ')
      : '';
    const subtitle = normalizeSpotifySpace(
      entity.subtitle || entityArtists || entity.show?.name || entity.description || ''
    );
    const artworkUrl = pickSafeHttpsUrl([
      entity.coverArt?.sources?.[0]?.url,
      entity.visualIdentity?.image?.[0]?.url,
      entity.images?.[0]?.url,
      entity.image?.url,
    ]);

    const tracks: SpotifyImportedTrack[] = [];
    if (Array.isArray(entity.trackList) && entity.trackList.length > 0) {
      for (let i = 0; i < Math.min(entity.trackList.length, 100); i++) {
        const item = entity.trackList[i] as Record<string, any>;
        const title = normalizeSpotifySpace(item.title || item.name);
        if (!title) continue;
        const spotifyUri = typeof item.uri === 'string' ? item.uri : '';
        const uriParts = spotifyUri.split(':');
        const idCandidate = uriParts[uriParts.length - 1] || '';
        const itemId = SPOTIFY_ID_RE.test(idCandidate)
          ? idCandidate
          : `${ref.id}_${i}`;
        const artist = normalizeSpotifySpace(
          item.subtitle ||
            (Array.isArray(item.artists)
              ? item.artists.map((a: { name?: string }) => normalizeSpotifySpace(a?.name)).filter(Boolean).join(', ')
              : '') ||
            entityArtists
        );
        const rawDur = Number(item.duration || item.duration_ms || 0);
        const durationSec =
          rawDur > 1500
            ? Math.max(15, Math.round(rawDur / 1000))
            : rawDur > 0
            ? Math.max(15, Math.round(rawDur))
            : 210;
        const previewUrl =
          typeof item.audioPreview?.url === 'string' && item.audioPreview.url.startsWith('https://')
            ? item.audioPreview.url
            : undefined;
        const trackArt = pickSafeHttpsUrl([
          item.coverArt?.sources?.[0]?.url,
          item.image?.url,
          artworkUrl,
        ]);

        tracks.push({
          id: itemId,
          spotifyUri: spotifyUri || `spotify:track:${itemId}`,
          title: title.slice(0, 140),
          artist: (artist || 'Artist').slice(0, 120),
          durationSec,
          previewUrl,
          artworkUrl: trackArt || undefined,
        });
      }
    } else if ((ref.kind === 'track' || ref.kind === 'episode') && entityTitle) {
      const rawDur = Number(entity.duration || entity.duration_ms || 0);
      const durationSec =
        rawDur > 1500
          ? Math.max(15, Math.round(rawDur / 1000))
          : rawDur > 0
          ? Math.max(15, Math.round(rawDur))
          : 210;
      const previewUrl =
        typeof entity.audioPreview?.url === 'string' && entity.audioPreview.url.startsWith('https://')
          ? entity.audioPreview.url
          : undefined;
      tracks.push({
        id: ref.id,
        spotifyUri: `spotify:${ref.kind}:${ref.id}`,
        title: entityTitle.slice(0, 140),
        artist: (subtitle || 'Artist').slice(0, 120),
        durationSec,
        previewUrl,
        artworkUrl: artworkUrl || undefined,
      });
    }

    return {
      kind: ref.kind,
      id: ref.id,
      title: entityTitle.slice(0, 160),
      subtitle: subtitle.slice(0, 180),
      artworkUrl,
      embedUrl: ref.embedUrl,
      canonicalUrl: ref.canonicalUrl,
      tracks,
      note:
        ref.kind === 'playlist' && tracks.length >= 100
          ? 'Showing the first 100 public playlist tracks.'
          : undefined,
    };
  } catch {
    return null;
  }
}

async function fetchSpotifyOembedFallback(
  ref: ParsedSpotifyRef,
  signal?: AbortSignal,
  note?: string
): Promise<SpotifyCollection> {
  try {
    const res = await fetch(
      `https://open.spotify.com/oembed?url=${encodeURIComponent(ref.canonicalUrl)}`,
      { signal }
    );
    if (res.ok && !isHtmlFallbackResponse(res)) {
      const data = (await res.json()) as {
        title?: string;
        thumbnail_url?: string;
        provider_name?: string;
      };
      return {
        kind: ref.kind,
        id: ref.id,
        title: normalizeSpotifySpace(data.title || 'Spotify'),
        subtitle: ref.kind === 'playlist' ? 'Spotify Playlist' : ref.kind === 'album' ? 'Spotify Album' : 'Spotify Track',
        artworkUrl:
          typeof data.thumbnail_url === 'string' && data.thumbnail_url.startsWith('https://')
            ? data.thumbnail_url
            : '',
        embedUrl: ref.embedUrl,
        canonicalUrl: ref.canonicalUrl,
        tracks: [],
        note,
      };
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') throw err;
  }
  return {
    kind: ref.kind,
    id: ref.id,
    title: ref.kind === 'playlist' ? 'Spotify Playlist' : ref.kind === 'album' ? 'Spotify Album' : 'Spotify Track',
    subtitle: 'Spotify Player',
    artworkUrl: '',
    embedUrl: ref.embedUrl,
    canonicalUrl: ref.canonicalUrl,
    tracks: [],
    note,
  };
}

function decodeMusicEntities(raw: unknown): string {
  const str = String(raw || '');
  return str
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#x27;/gi, "'")
    .replace(/&#x2F;/gi, '/')
    .replace(/&nbsp;/g, ' ')
    .trim();
}

function normalizeSaavnItem(item: Record<string, any>): MusicTrack | null {
  const downloads: Array<{ quality?: string; url?: string; link?: string }> = Array.isArray(
    item.downloadUrl
  )
    ? item.downloadUrl
    : [];
  const getHref = (d?: { url?: string; link?: string }) => String(d?.link || d?.url || '');
  const pickStream =
    getHref(downloads.find((d) => d.quality === '160kbps')) ||
    getHref(downloads.find((d) => d.quality === '320kbps')) ||
    getHref(downloads.find((d) => d.quality === '96kbps')) ||
    getHref(downloads[downloads.length - 1]);
  if (!pickStream || !pickStream.startsWith('https://')) return null;

  const images: Array<{ quality?: string; url?: string; link?: string }> = Array.isArray(item.image)
    ? item.image
    : [];
  const artworkUrl =
    getHref(images.find((img) => img.quality === '500x500')) ||
    getHref(images[images.length - 1]);

  let primaryArtists = '';
  if (Array.isArray(item.artists?.primary)) {
    primaryArtists = item.artists.primary
      .map((a: { name?: string }) => decodeMusicEntities(a?.name))
      .filter(Boolean)
      .join(', ');
  } else if (typeof item.primaryArtists === 'string') {
    primaryArtists = decodeMusicEntities(item.primaryArtists);
  } else if (Array.isArray(item.primaryArtists)) {
    primaryArtists = item.primaryArtists
      .map((a: { name?: string }) => decodeMusicEntities(a?.name))
      .filter(Boolean)
      .join(', ');
  }

  return {
    id: `saavn_${item.id || Math.random().toString(36).slice(2)}`,
    title: decodeMusicEntities(item.name || 'Untitled Track').slice(0, 140),
    artist: (primaryArtists || 'Unknown Artist').slice(0, 110),
    album: decodeMusicEntities(item.album?.name || '').slice(0, 100),
    artworkUrl: artworkUrl.startsWith('https://') ? artworkUrl : '',
    previewUrl: pickStream,
    durationSec: Math.max(30, Math.round(Number(item.duration || 210))),
    source: 'saavn',
  };
}

async function searchSongsDirectCors(
  rawQuery: string,
  maxItems = 18,
  signal?: AbortSignal
): Promise<MusicTrack[]> {
  const q = encodeURIComponent(rawQuery);

  // 1. Primary & backup CORS-enabled full-length catalogs (160/320kbps AAC)
  const saavnEndpoints = [
    `https://jiosaavn-api-privatecvc2.vercel.app/search/songs?query=${q}&limit=${maxItems}`,
    `https://saavn.sumit.co/api/search/songs?query=${q}&limit=${maxItems}`,
  ];

  for (const endpoint of saavnEndpoints) {
    try {
      const saavnRes = await fetch(endpoint, { signal });
      if (saavnRes.ok && !isHtmlFallbackResponse(saavnRes)) {
        const saavnJson = (await saavnRes.json()) as {
          data?: { results?: Array<Record<string, any>> };
        };
        const results = Array.isArray(saavnJson.data?.results) ? saavnJson.data.results : [];
        const tracks = results
          .map((item) => normalizeSaavnItem(item))
          .filter((t): t is MusicTrack => Boolean(t));
        if (tracks.length > 0) return tracks;
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') throw err;
    }
  }

  // 2. Secondary full-length catalog (Audius)
  try {
    const audiusRes = await fetch(
      `https://discoveryprovider.audius.co/v1/tracks/search?query=${q}&app_name=RoomKhata`,
      { signal }
    );
    if (audiusRes.ok && !isHtmlFallbackResponse(audiusRes)) {
      const audiusJson = (await audiusRes.json()) as { data?: Array<Record<string, any>> };
      const tracks: MusicTrack[] = (Array.isArray(audiusJson.data) ? audiusJson.data : [])
        .slice(0, maxItems)
        .filter((item) => typeof item.id === 'string' && item.id.length > 0)
        .map((item) => ({
          id: `audius_${item.id}`,
          title: String(item.title || 'Untitled Track').slice(0, 140),
          artist: String(item.user?.name || 'Artist').slice(0, 110),
          album: String(item.genre || 'Independent Stream').slice(0, 100),
          artworkUrl: String(item.artwork?.['480x480'] || item.artwork?.['150x150'] || ''),
          previewUrl: `https://discoveryprovider.audius.co/v1/tracks/${encodeURIComponent(
            item.id
          )}/stream?app_name=RoomKhata`,
          durationSec: Math.max(30, Math.round(Number(item.duration || 180))),
          source: 'audius',
        }));
      if (tracks.length > 0) return tracks;
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') throw err;
  }

  // 3. Final CORS-enabled preview fallback (iTunes)
  try {
    const itunesRes = await fetch(
      `https://itunes.apple.com/search?term=${q}&media=music&entity=song&country=IN&limit=${maxItems}`,
      { signal }
    );
    if (itunesRes.ok && !isHtmlFallbackResponse(itunesRes)) {
      const data = (await itunesRes.json()) as { results?: Array<Record<string, any>> };
      const tracks: MusicTrack[] = (Array.isArray(data.results) ? data.results : [])
        .filter((item) => typeof item.previewUrl === 'string' && item.previewUrl.startsWith('https://'))
        .map((item) => ({
          id: `itunes_${item.trackId || Math.random().toString(36).slice(2)}`,
          title: String(item.trackName || 'Untitled Track').slice(0, 140),
          artist: String(item.artistName || 'Unknown Artist').slice(0, 100),
          album: String(item.collectionName || '').slice(0, 100),
          artworkUrl: String(item.artworkUrl100 || '').replace('100x100bb', '600x600bb'),
          previewUrl: String(item.previewUrl),
          durationSec: 30,
          source: 'itunes',
        }));
      if (tracks.length > 0) return tracks;
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') throw err;
  }

  return [];
}

function cleanTrackTitleForMatch(title: string): string {
  return title
    .replace(/\s*\((?:feat\.?|ft\.?|with|from)\b[^)]*\)/gi, '')
    .replace(/\s*\[(?:feat\.?|ft\.?|with|from)\b[^\]]*\]/gi, '')
    .replace(/\s*-\s*(?:from|feat\.?|ft\.?)\s+.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeForMatch(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

function pickBestMatchedTrack(
  candidates: MusicTrack[],
  targetTitle: string,
  targetArtist: string
): MusicTrack | null {
  if (candidates.length === 0) return null;
  const titleTokens = new Set(tokenizeForMatch(targetTitle));
  const artistTokens = new Set(tokenizeForMatch(targetArtist));
  let best: MusicTrack | null = null;
  let bestScore = -1;

  for (const c of candidates) {
    if (!c.previewUrl) continue;
    let score = c.source === 'saavn' ? 12 : c.source === 'audius' ? 6 : 1;
    const cTitle = tokenizeForMatch(c.title);
    const cArtist = tokenizeForMatch(c.artist);
    for (const tok of titleTokens) {
      if (cTitle.includes(tok)) score += 5;
    }
    for (const tok of artistTokens) {
      if (cArtist.includes(tok)) score += 3;
    }
    if (c.durationSec >= 90) score += 4;
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best || candidates[0];
}

export const musicService = {
  async searchSongs(queryText: string, signal?: AbortSignal, maxItems = 18): Promise<MusicTrack[]> {
    const cleanQuery = queryText.trim() || 'hindi lofi chill';
    const q = encodeURIComponent(cleanQuery);

    // Inside native Android APK / bundled shell, query CORS-enabled full-length catalogs directly first
    // so AI Studio preview proxy cookie checks never block full-song playback.
    if (isNativeOrBundledShell()) {
      const direct = await searchSongsDirectCors(cleanQuery, maxItems, signal);
      if (direct.length > 0) return direct;
    }

    const idToken = await auth.currentUser?.getIdToken().catch(() => '');
    if (idToken) {
      try {
        const res = await fetchGetWithApiFallback({
          apiPathWithQuery: `/api/music/search?q=${q}&country=IN&limit=${maxItems}`,
          idToken,
          signal,
        });
        if (res && res.ok && !isHtmlFallbackResponse(res)) {
          const json = (await res.json()) as { tracks?: MusicTrack[] };
          if (Array.isArray(json.tracks) && json.tracks.length > 0) {
            return json.tracks;
          }
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') throw err;
      }
    }

    // Seamless fallback if backend route returned HTML, empty, or unreachable
    if (!isNativeOrBundledShell()) {
      return searchSongsDirectCors(cleanQuery, maxItems, signal);
    }
    return [];
  },

  async resolveSpotify(rawInput: string, signal?: AbortSignal): Promise<SpotifyCollection> {
    const parsedInput = parseSpotifyInput(rawInput);
    if (!parsedInput) {
      throw new Error(
        'Please paste a valid Spotify playlist, album, or track link (or Spotify share text).'
      );
    }

    const isNativeAndroid = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

    // Native Android APK: fetch directly from allowlisted Spotify host via Capacitor plugin (bypasses CORS & preview cookie gate)
    if (isNativeAndroid) {
      let ref = parsedInput.parsed;
      if (!ref && parsedInput.shortUrl) {
        const resolvedShort = await fetchNativeSpotifyPage(parsedInput.shortUrl);
        if (resolvedShort?.finalUrl) {
          ref = parseSpotifyInput(resolvedShort.finalUrl)?.parsed;
        }
        if (!ref && resolvedShort?.body) {
          ref = parseSpotifyInput(resolvedShort.body.slice(0, 200_000), 200_000)?.parsed;
        }
      }
      if (!ref) {
        throw new Error('Could not open that Spotify short link. Please paste the full open.spotify.com link.');
      }

      const embedPage = await fetchNativeSpotifyPage(
        `https://open.spotify.com/embed/${ref.kind}/${ref.id}`
      );
      if (embedPage && embedPage.status >= 200 && embedPage.status < 300 && embedPage.body) {
        const col = parseSpotifyEmbedHtml(embedPage.body, ref);
        if (col) return col;
      }
      return fetchSpotifyOembedFallback(
        ref,
        signal,
        'Public track list could not be read for this link. If the playlist is private, set it to Public in Spotify or use the embedded player below.'
      );
    }

    // Web / PWA: use authenticated backend resolver first
    const idToken = await auth.currentUser?.getIdToken().catch(() => '');
    if (idToken) {
      try {
        const res = await fetchGetWithApiFallback({
          apiPathWithQuery: `/api/music/spotify?url=${encodeURIComponent(rawInput.trim())}`,
          idToken,
          signal,
        });
        if (res && !isHtmlFallbackResponse(res)) {
          const json = (await res.json().catch(() => ({}))) as Partial<SpotifyCollection> & {
            ok?: boolean;
            error?: string;
          };
          if (res.ok && json.ok && json.kind && json.id && json.embedUrl) {
            return {
              kind: json.kind,
              id: json.id,
              title: json.title || 'Spotify',
              subtitle: json.subtitle || '',
              artworkUrl: json.artworkUrl || '',
              embedUrl: json.embedUrl,
              canonicalUrl: json.canonicalUrl || `https://open.spotify.com/${json.kind}/${json.id}`,
              tracks: Array.isArray(json.tracks) ? json.tracks : [],
              note: json.note,
            };
          }
          if (res.status === 400 && json.error) {
            throw new Error(json.error);
          }
        }
      } catch (err) {
        if (err instanceof Error && (err.name === 'AbortError' || /valid Spotify/i.test(err.message))) {
          throw err;
        }
      }
    }

    if (parsedInput.parsed) {
      return fetchSpotifyOembedFallback(
        parsedInput.parsed,
        signal,
        'Loaded Spotify player. If track list import is unavailable, tap Play inside the Spotify card below.'
      );
    }
    throw new Error('Could not resolve that Spotify link right now. Please try pasting the full open.spotify.com URL.');
  },

  async matchSpotifyTrackToFullSong(
    track: SpotifyImportedTrack,
    fallbackCover?: string,
    signal?: AbortSignal
  ): Promise<MusicTrack> {
    const cleanTitle = cleanTrackTitleForMatch(track.title) || track.title;
    const firstArtist = (track.artist || '').split(/[,&]/)[0]?.trim() || '';
    const primaryQuery = firstArtist ? `${cleanTitle} ${firstArtist}` : cleanTitle;

    let candidates = await this.searchSongs(primaryQuery, signal, 6);
    if (candidates.length === 0 && cleanTitle !== primaryQuery) {
      candidates = await this.searchSongs(cleanTitle, signal, 6);
    }

    const best = pickBestMatchedTrack(candidates, cleanTitle, track.artist);
    if (best && best.previewUrl && best.source !== 'itunes') {
      return {
        id: `sp_${track.id}`,
        title: track.title,
        artist: track.artist || best.artist,
        album: best.album,
        artworkUrl: track.artworkUrl || best.artworkUrl || fallbackCover || '',
        previewUrl: best.previewUrl,
        spotifyUriOrUrl: track.spotifyUri,
        durationSec: best.durationSec || track.durationSec || 210,
        source: best.source,
      };
    }

    if (best && best.previewUrl) {
      return {
        id: `sp_${track.id}`,
        title: track.title,
        artist: track.artist || best.artist,
        album: best.album,
        artworkUrl: track.artworkUrl || best.artworkUrl || fallbackCover || '',
        previewUrl: best.previewUrl,
        spotifyUriOrUrl: track.spotifyUri,
        durationSec: best.durationSec || 30,
        source: best.source,
      };
    }

    if (track.previewUrl) {
      return {
        id: `sp_${track.id}`,
        title: track.title,
        artist: track.artist || 'Spotify',
        artworkUrl: track.artworkUrl || fallbackCover || '',
        previewUrl: track.previewUrl,
        spotifyUriOrUrl: track.spotifyUri,
        durationSec: 30,
        source: 'itunes',
      };
    }

    throw new Error(`Could not find a playable stream for "${track.title}".`);
  },

  subscribeRoomQueue(
    roomId: string,
    onData: (tracks: MusicTrack[]) => void
  ): () => void {
    if (!roomId) {
      onData([]);
      return () => {};
    }
    const path = `rooms/${roomId}/music_queue`;
    let isDisposed = false;
    let fallbackUnsub: (() => void) | null = null;
    const colRef = collection(db, 'rooms', roomId, 'music_queue');
    const q = query(colRef, orderBy('createdAt', 'desc'), limit(40));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items: MusicTrack[] = snap.docs.map((d) => ({
          ...(d.data() as MusicTrack),
          id: d.id,
        }));
        onData(items);
      },
      (err) => {
        if (isDisposed) return;
        const code = (err as { code?: string })?.code;
        if (code === 'failed-precondition') {
          fallbackUnsub = onSnapshot(
            query(colRef, limit(40)),
            (snap2) => {
              const items: MusicTrack[] = snap2.docs
                .map((d) => ({
                  ...(d.data() as MusicTrack),
                  id: d.id,
                }))
                .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
              onData(items);
            },
            (err2) => {
              console.error(
                'Firestore Error: ',
                JSON.stringify(buildFirestoreErrorInfo(err2, OperationType.LIST, path))
              );
              onData([]);
            }
          );
          return;
        }
        console.error(
          'Firestore Error: ',
          JSON.stringify(buildFirestoreErrorInfo(err, OperationType.LIST, path))
        );
        onData([]);
      }
    );
    return () => {
      isDisposed = true;
      unsub();
      if (fallbackUnsub) fallbackUnsub();
    };
  },

  async addToRoomQueue(
    roomId: string,
    track: MusicTrack,
    user: { uid: string; name: string }
  ): Promise<string> {
    const path = `rooms/${roomId}/music_queue`;
    try {
      const ref = await addDoc(
        collection(db, 'rooms', roomId, 'music_queue'),
        sanitizeForFirestore({
          trackId: track.id,
          title: track.title.slice(0, 160),
          artist: track.artist.slice(0, 120),
          artworkUrl: track.artworkUrl || '',
          previewUrl: track.previewUrl || '',
          ambientPresetId: track.ambientPresetId || '',
          spotifyUriOrUrl: track.spotifyUriOrUrl || '',
          source: track.source,
          durationSec: Math.max(15, Math.round(track.durationSec || 30)),
          addedByUid: user.uid,
          addedByName: user.name,
          createdAt: new Date().toISOString(),
        })
      );
      return ref.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  },

  async removeFromRoomQueue(roomId: string, queueDocId: string): Promise<void> {
    const path = `rooms/${roomId}/music_queue/${queueDocId}`;
    try {
      await deleteDoc(doc(db, 'rooms', roomId, 'music_queue', queueDocId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  },
};
