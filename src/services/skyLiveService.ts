import { Capacitor } from '@capacitor/core';
import { auth } from '../lib/firebase';
import { checkAllAppPermissions, requestAppPermissions } from '../lib/appPermissions';
import {
  hasCustomPublicServerOrigin,
  isNativeOrBundledShell,
  isSleepableFreeHost,
  resolveWsUrls,
} from './apiBase';
import { refreshPublicServerOriginFromCloud } from './publicServerSync';

export type SkyCallMode = 'friend' | 'room';
export type SkyCallVoice = 'Zephyr' | 'Kore' | 'Puck' | 'Aoede' | 'Charon' | 'Fenrir';
export type SkyCallStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'ended'
  | 'error';

export interface SkyLiveTranscriptTurn {
  id: string;
  speaker: 'user' | 'sky';
  text: string;
  timestamp: string;
}

export interface SkyLiveCallbacks {
  onStatusChange?: (status: SkyCallStatus, detail?: string) => void;
  onTranscript?: (speaker: 'user' | 'sky', textDelta: string) => void;
  onMicLevel?: (level: number) => void;
  onSpeakerLevel?: (level: number) => void;
  onAudioBlocked?: (blocked: boolean) => void;
  onTurnComplete?: () => void;
  onError?: (message: string) => void;
}

const TARGET_INPUT_RATE = 16000;
const MODEL_OUTPUT_RATE = 24000;
const MAX_WS_BUFFERED_BYTES = 256 * 1024;

let prewarmedOutputCtx: AudioContext | null = null;
let prewarmedInputCtx: AudioContext | null = null;

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

function playSilentUnlockPulse(ctx: AudioContext) {
  try {
    const buffer = ctx.createBuffer(1, 1, ctx.sampleRate || 24000);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    src.start(0);
    src.stop(0.001);
  } catch {
    // ignore unlock pulse failures
  }
}

/**
 * Must be called synchronously inside a user tap/click handler so iOS Safari and
 * restricted mobile WebViews unlock audio playback before async WebSocket setup.
 */
export function prewarmSkyLiveAudio(): void {
  const Ctor = getAudioContextCtor();
  if (!Ctor) return;
  try {
    if (!prewarmedOutputCtx || prewarmedOutputCtx.state === 'closed') {
      prewarmedOutputCtx = new Ctor();
    }
    if (prewarmedOutputCtx.state === 'suspended') {
      void prewarmedOutputCtx.resume().catch(() => {});
    }
    playSilentUnlockPulse(prewarmedOutputCtx);

    if (!prewarmedInputCtx || prewarmedInputCtx.state === 'closed') {
      prewarmedInputCtx = new Ctor();
    }
    if (prewarmedInputCtx.state === 'suspended') {
      void prewarmedInputCtx.resume().catch(() => {});
    }
  } catch {
    // ignore — controller will construct fresh contexts in start()
  }
}

function takePrewarmedContext(kind: 'input' | 'output'): AudioContext | null {
  if (kind === 'output') {
    const ctx = prewarmedOutputCtx;
    prewarmedOutputCtx = null;
    return ctx && ctx.state !== 'closed' ? ctx : null;
  }
  const ctx = prewarmedInputCtx;
  prewarmedInputCtx = null;
  return ctx && ctx.state !== 'closed' ? ctx : null;
}

/**
 * Anti-aliased box-filter downsampler / linear upsampler so microphones running at
 * 44.1kHz, 48kHz, or 32kHz deliver crisp 16kHz PCM on every Android/iOS/desktop device.
 */
function resampleFloat32(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (!fromRate || !toRate || Math.abs(fromRate - toRate) < 10) {
    return input;
  }
  const ratio = fromRate / toRate;
  const outLength = Math.max(1, Math.round(input.length / ratio));
  const output = new Float32Array(outLength);

  if (ratio > 1) {
    let offsetBuffer = 0;
    for (let i = 0; i < outLength; i++) {
      const nextOffset = Math.min(input.length, Math.round((i + 1) * ratio));
      let sum = 0;
      let count = 0;
      for (let j = offsetBuffer; j < nextOffset; j++) {
        sum += input[j];
        count++;
      }
      output[i] = count > 0 ? sum / count : 0;
      offsetBuffer = nextOffset;
    }
  } else {
    for (let i = 0; i < outLength; i++) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const a = input[idx] ?? 0;
      const b = input[Math.min(input.length - 1, idx + 1)] ?? a;
      output[i] = a + (b - a) * frac;
    }
  }
  return output;
}

function pcmFloat32ToBase64(input: Float32Array): string {
  const len = input.length;
  const pcm16 = new Int16Array(len);
  for (let i = 0; i < len; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(pcm16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64PcmToFloat32(base64: string): { samples: Float32Array; rms: number } {
  const binary = atob(base64);
  const byteLen = binary.length;
  const sampleCount = Math.floor(byteLen / 2);
  const bytes = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const samples = new Float32Array(sampleCount);
  let sumSq = 0;
  for (let i = 0; i < sampleCount; i++) {
    const s = view.getInt16(i * 2, true) / 32768;
    samples[i] = s;
    sumSq += s * s;
  }
  const rms = sampleCount > 0 ? Math.min(1, Math.sqrt(sumSq / sampleCount) * 2.6) : 0;
  return { samples, rms };
}

export class SkyLiveCallController {
  private ws: WebSocket | null = null;
  private inputCtx: AudioContext | null = null;
  private outputCtx: AudioContext | null = null;
  private micStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private silentGain: GainNode | null = null;
  private activePlaybackNodes = new Set<AudioBufferSourceNode>();
  private nextStartTime = 0;
  private muted = false;
  private speakerMuted = false;
  private stopped = false;
  private hasTerminalError = false;
  private isReady = false;
  private authRetried = false;
  private connectRetries = 0;
  private readyTimer: number | null = null;
  private keepaliveTimer: number | null = null;
  private wakeLock: { release: () => Promise<void> } | null = null;
  private visibilityHandler: (() => void) | null = null;
  private callbacks: SkyLiveCallbacks;

  constructor(callbacks: SkyLiveCallbacks) {
    this.callbacks = callbacks;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
  }

  setSpeakerMuted(speakerMuted: boolean) {
    this.speakerMuted = speakerMuted;
    if (speakerMuted) {
      this.stopQueuedPlayback();
    }
  }

  async resumeAudio(): Promise<void> {
    try {
      if (this.outputCtx && this.outputCtx.state === 'suspended') {
        await this.outputCtx.resume();
        playSilentUnlockPulse(this.outputCtx);
      }
      if (this.inputCtx && this.inputCtx.state === 'suspended') {
        await this.inputCtx.resume();
      }
      const blocked = Boolean(this.outputCtx && this.outputCtx.state !== 'running');
      this.callbacks.onAudioBlocked?.(blocked);
    } catch {
      this.callbacks.onAudioBlocked?.(true);
    }
  }

  private async acquireWakeLock() {
    try {
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
      };
      if (nav.wakeLock && !this.stopped && document.visibilityState === 'visible') {
        this.wakeLock = await nav.wakeLock.request('screen');
      }
    } catch {
      // wake lock optional
    }
  }

  private releaseWakeLock() {
    if (this.visibilityHandler) {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
      this.visibilityHandler = null;
    }
    if (this.wakeLock) {
      void this.wakeLock.release().catch(() => {});
      this.wakeLock = null;
    }
  }

  private emitTerminalError(message: string) {
    this.hasTerminalError = true;
    this.callbacks.onStatusChange?.('error', message);
    this.callbacks.onError?.(message);
  }

  private stopQueuedPlayback() {
    this.activePlaybackNodes.forEach((node) => {
      try {
        node.stop();
        node.disconnect();
      } catch {
        // ignore stopped nodes
      }
    });
    this.activePlaybackNodes.clear();
    this.nextStartTime = this.outputCtx ? this.outputCtx.currentTime : 0;
    this.callbacks.onSpeakerLevel?.(0);
  }

  private schedulePcm24kChunk(base64Pcm: string) {
    if (this.stopped || this.speakerMuted || !this.outputCtx) return;

    if (this.outputCtx.state === 'suspended') {
      void this.outputCtx
        .resume()
        .then(() => {
          this.callbacks.onAudioBlocked?.(this.outputCtx?.state !== 'running');
        })
        .catch(() => {
          this.callbacks.onAudioBlocked?.(true);
        });
      if (this.outputCtx.state === 'suspended') {
        this.callbacks.onAudioBlocked?.(true);
      }
    } else {
      this.callbacks.onAudioBlocked?.(false);
    }

    const { samples, rms } = base64PcmToFloat32(base64Pcm);
    if (samples.length === 0) return;

    this.callbacks.onSpeakerLevel?.(rms);

    let buffer: AudioBuffer;
    try {
      buffer = this.outputCtx.createBuffer(1, samples.length, MODEL_OUTPUT_RATE);
      buffer.getChannelData(0).set(samples);
    } catch {
      // Some older Android WebViews reject non-native sampleRate in createBuffer
      const resampled = resampleFloat32(samples, MODEL_OUTPUT_RATE, this.outputCtx.sampleRate || 48000);
      buffer = this.outputCtx.createBuffer(1, resampled.length, this.outputCtx.sampleRate || 48000);
      buffer.getChannelData(0).set(resampled);
    }

    const node = this.outputCtx.createBufferSource();
    node.buffer = buffer;
    node.connect(this.outputCtx.destination);

    const now = this.outputCtx.currentTime;
    // Clamp runaway latency drift after backgrounding or jitter spikes
    if (this.nextStartTime > now + 1.8) {
      this.nextStartTime = now + 0.04;
    }
    const startAt = Math.max(now + 0.015, this.nextStartTime);
    this.nextStartTime = startAt + buffer.duration;

    this.activePlaybackNodes.add(node);
    node.onended = () => {
      this.activePlaybackNodes.delete(node);
      if (this.activePlaybackNodes.size === 0) {
        this.callbacks.onSpeakerLevel?.(0);
      }
    };
    node.start(startAt);
  }

  private async openMicrophone(): Promise<MediaStream> {
    if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
      try {
        const perm = await checkAllAppPermissions();
        if (perm.microphone === 'permanently_denied') {
          throw new Error(
            'Microphone Android Settings me blocked hai. Settings > Apps > Room Khata > Permissions me Microphone allow karein.'
          );
        }
        if (perm.microphone !== 'granted') {
          const updated = await requestAppPermissions('microphone');
          if (updated.microphone !== 'granted') {
            throw new Error('Microphone permission denied. Please allow mic access to talk with Sky.');
          }
        }
      } catch (e) {
        if (e instanceof Error && /Microphone/i.test(e.message)) throw e;
      }
    }

    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (err: unknown) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'OverconstrainedError' || name === 'NotFoundError' || name === 'TypeError') {
        return await navigator.mediaDevices.getUserMedia({ audio: true });
      }
      throw err;
    }
  }

  async start(params: {
    mode: SkyCallMode;
    voiceName: SkyCallVoice;
    userName: string;
    memorySummary?: string;
    roomContextSummary?: string;
    personalSummary?: string;
  }): Promise<void> {
    this.stopped = false;
    this.hasTerminalError = false;
    this.isReady = false;
    this.authRetried = false;
    this.connectRetries = 0;
    this.callbacks.onAudioBlocked?.(false);
    this.callbacks.onStatusChange?.('connecting', 'Connecting voice line...');

    if (!auth.currentUser) {
      this.emitTerminalError('Please sign in first to call Sky.');
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.emitTerminalError('Microphone capture is not available in this browser.');
      return;
    }

    const AudioCtx = getAudioContextCtor();
    if (!AudioCtx) {
      this.emitTerminalError('Audio playback is not supported on this device.');
      return;
    }

    if (isNativeOrBundledShell() && !hasCustomPublicServerOrigin()) {
      this.callbacks.onStatusChange?.('connecting', 'Checking live server...');
      await refreshPublicServerOriginFromCloud(2500);
      if (this.stopped) return;
      if (!hasCustomPublicServerOrigin()) {
        this.emitTerminalError(
          'Sky Live Call abhi private preview mode me hai. Abhi baat karne ke liye neeche "Open in Chrome" dabayein — aur sabhi phones ke APK me direct chalane ke liye app ko Publish karke naya link ek baar Chrome me kholkar login kar lein.'
        );
        return;
      }
    }

    let idToken = '';
    try {
      // Use native hardware sample rate so iOS Safari, Firefox, and Android WebView never throw
      this.inputCtx = takePrewarmedContext('input') || new AudioCtx();
      this.outputCtx = takePrewarmedContext('output') || new AudioCtx();
      await this.inputCtx.resume().catch(() => {});
      await this.outputCtx.resume().catch(() => {});

      if (this.outputCtx.state !== 'running') {
        this.callbacks.onAudioBlocked?.(true);
      }

      const [cachedToken, stream] = await Promise.all([
        auth.currentUser.getIdToken().catch(() => ''),
        this.openMicrophone(),
      ]);
      idToken = cachedToken;
      this.micStream = stream;
    } catch (err: unknown) {
      const name = err instanceof Error ? err.name : '';
      let msg = 'Could not start microphone on this device.';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        msg = 'Microphone permission denied. Please allow mic access to talk with Sky.';
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        msg = 'No microphone was found on this device.';
      } else if (name === 'NotReadableError' || name === 'TrackStartError') {
        msg = 'Microphone is busy in another app. Close other calls/recorders and retry.';
      } else if (err instanceof Error && err.message) {
        msg = err.message;
      }
      this.emitTerminalError(msg);
      this.stop();
      return;
    }

    if (this.stopped) return;

    if (!idToken && auth.currentUser) {
      idToken = await auth.currentUser.getIdToken(true).catch(() => '');
      this.authRetried = true;
    }
    if (!idToken) {
      this.emitTerminalError('Please sign in first to call Sky.');
      this.stop();
      return;
    }

    await this.openSocketAndInit(params, idToken);
  }

  private async openSocketAndInit(
    params: {
      mode: SkyCallMode;
      voiceName: SkyCallVoice;
      userName: string;
      memorySummary?: string;
      roomContextSummary?: string;
      personalSummary?: string;
    },
    idToken: string
  ): Promise<void> {
    if (this.stopped) return;
    if (this.readyTimer !== null) {
      window.clearTimeout(this.readyTimer);
      this.readyTimer = null;
    }
    if (this.keepaliveTimer !== null) {
      window.clearInterval(this.keepaliveTimer);
      this.keepaliveTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.onmessage = null;
        this.ws.close(1000, 'Reconnecting');
      } catch {
        // ignore
      }
      this.ws = null;
    }

    const hasPublishedServer = hasCustomPublicServerOrigin();
    const sleepableHost = isSleepableFreeHost();
    const canAutoRetry = !isNativeOrBundledShell() || hasPublishedServer;
    const maxConnectRetries = canAutoRetry ? (sleepableHost ? 2 : 1) : 0;
    const wsConnectTimeoutMs = hasPublishedServer ? (sleepableHost ? 18000 : 10500) : 4500;
    const wsUrls = resolveWsUrls('/ws/sky-live');
    let connectedWs: WebSocket | null = null;
    let connectErr = 'Could not connect live voice call server.';

    for (const url of wsUrls) {
      if (this.stopped) return;
      try {
        connectedWs = await new Promise<WebSocket>((resolve, reject) => {
          const candidate = new WebSocket(url);
          const timeout = window.setTimeout(() => {
            try {
              candidate.close();
            } catch {
              // ignore
            }
            reject(new Error('Voice server connection timed out. Please retry.'));
          }, wsConnectTimeoutMs);
          candidate.onopen = () => {
            window.clearTimeout(timeout);
            resolve(candidate);
          };
          candidate.onerror = () => {
            window.clearTimeout(timeout);
            reject(new Error('Could not reach live voice server.'));
          };
          candidate.onclose = (ev) => {
            window.clearTimeout(timeout);
            reject(new Error(ev.reason || 'Voice connection closed before opening.'));
          };
        });
        break;
      } catch (e) {
        connectErr = e instanceof Error ? e.message : connectErr;
      }
    }

    if (!connectedWs || this.stopped) {
      if (!this.stopped) {
        if (this.connectRetries < maxConnectRetries) {
          this.connectRetries++;
          this.callbacks.onStatusChange?.(
            'connecting',
            sleepableHost ? 'Waking server (~30s)...' : 'Waking voice server...'
          );
          window.setTimeout(() => {
            if (!this.stopped) {
              void this.openSocketAndInit(params, idToken);
            }
          }, sleepableHost ? 3000 : 800);
          return;
        }
        const friendlyErr =
          isNativeOrBundledShell() && !hasPublishedServer
            ? 'Sky Live Call abhi private preview mode me hai. Abhi baat karne ke liye neeche "Open in Chrome" dabayein — aur sabhi phones ke APK me direct chalane ke liye app ko Publish karke naya link ek baar Chrome me kholkar login kar lein.'
            : isNativeOrBundledShell() && hasPublishedServer
            ? 'Live voice server abhi start ho raha hai ya connection weak hai. Please tap Retry Call.'
            : connectErr;
        this.emitTerminalError(friendlyErr);
      }
      this.stop();
      return;
    }

    this.ws = connectedWs;

    this.readyTimer = window.setTimeout(() => {
      if (!this.stopped && this.ws === connectedWs && !this.isReady) {
        if (this.connectRetries < maxConnectRetries) {
          this.connectRetries++;
          this.callbacks.onStatusChange?.('connecting', 'Retrying voice line...');
          void this.openSocketAndInit(params, idToken);
          return;
        }
        this.emitTerminalError('Sky took too long to answer. Please tap Retry Call.');
        this.stop();
      }
    }, 12000);

    this.keepaliveTimer = window.setInterval(() => {
      if (connectedWs.readyState === WebSocket.OPEN) {
        try {
          connectedWs.send(JSON.stringify({ type: 'ping' }));
        } catch {
          // ignore
        }
      }
    }, 20000);

    if (!this.visibilityHandler) {
      this.visibilityHandler = () => {
        if (document.visibilityState === 'visible' && !this.stopped) {
          void this.acquireWakeLock();
          void this.inputCtx?.resume().catch(() => {});
          void this.outputCtx?.resume().catch(() => {});
        }
      };
      document.addEventListener('visibilitychange', this.visibilityHandler);
    }
    void this.acquireWakeLock();

    connectedWs.onmessage = (event) => {
      if (this.stopped || this.ws !== connectedWs) return;
      let msg: Record<string, any>;
      try {
        msg = JSON.parse(String(event.data || '{}'));
      } catch {
        return;
      }

      if (msg.type === 'pong') {
        return;
      } else if (msg.type === 'ready') {
        this.isReady = true;
        if (this.readyTimer !== null) {
          window.clearTimeout(this.readyTimer);
          this.readyTimer = null;
        }
        this.callbacks.onStatusChange?.('connected', 'Sky is listening');
        this.startMicStreaming();
      } else if (msg.type === 'audio' && typeof msg.data === 'string') {
        this.schedulePcm24kChunk(msg.data);
      } else if (msg.type === 'interrupted') {
        this.stopQueuedPlayback();
      } else if (msg.type === 'inputTranscript' && typeof msg.text === 'string') {
        this.callbacks.onTranscript?.('user', msg.text);
      } else if (msg.type === 'outputTranscript' && typeof msg.text === 'string') {
        this.callbacks.onTranscript?.('sky', msg.text);
      } else if (msg.type === 'turnComplete') {
        this.callbacks.onTurnComplete?.();
      } else if (msg.type === 'error') {
        if (this.readyTimer !== null) {
          window.clearTimeout(this.readyTimer);
          this.readyTimer = null;
        }
        const errCode = String(msg.code || '');
        const errMsg = String(msg.message || 'Voice call error');
        const isAuthErr =
          errCode === 'AUTH_INVALID' || /auth|token|session|sign in|expired/i.test(errMsg);

        if (!this.isReady && isAuthErr && !this.authRetried && auth.currentUser) {
          this.authRetried = true;
          this.callbacks.onStatusChange?.('connecting', 'Refreshing session...');
          void auth.currentUser
            .getIdToken(true)
            .then((fresh) => {
              if (!this.stopped && fresh) {
                return this.openSocketAndInit(params, fresh);
              }
              this.emitTerminalError(errMsg);
            })
            .catch(() => this.emitTerminalError(errMsg));
          return;
        }

        if (!this.isReady && !isAuthErr && this.connectRetries < maxConnectRetries) {
          this.connectRetries++;
          this.callbacks.onStatusChange?.('connecting', 'Reconnecting voice line...');
          window.setTimeout(() => {
            if (!this.stopped) {
              void this.openSocketAndInit(params, idToken);
            }
          }, 400);
          return;
        }

        this.emitTerminalError(errMsg);
      } else if (msg.type === 'ended') {
        if (!this.hasTerminalError) {
          this.callbacks.onStatusChange?.('ended', 'Call ended');
        }
      }
    };

    connectedWs.onclose = (ev) => {
      if (this.ws !== connectedWs) return;
      if (!this.stopped && !this.hasTerminalError) {
        const reason = ev.reason ? `Call disconnected: ${ev.reason}` : 'Call disconnected';
        this.callbacks.onStatusChange?.(ev.code === 1000 ? 'ended' : 'error', reason);
        if (ev.code !== 1000) {
          this.callbacks.onError?.(reason);
        }
      }
    };

    connectedWs.send(
      JSON.stringify({
        type: 'init',
        idToken,
        mode: params.mode,
        voiceName: params.voiceName,
        userName: params.userName,
        memorySummary: params.memorySummary || '',
        roomContextSummary: params.roomContextSummary || '',
        personalSummary: params.personalSummary || '',
      })
    );
  }

  private startMicStreaming() {
    if (!this.inputCtx || !this.micStream || this.stopped) return;

    const nativeRate = this.inputCtx.sampleRate || 48000;
    const bufferSize = nativeRate >= 44100 ? 4096 : 2048;

    this.sourceNode = this.inputCtx.createMediaStreamSource(this.micStream);
    this.processor = this.inputCtx.createScriptProcessor(bufferSize, 1, 1);

    // Connect through silent GainNode so processor fires cleanly without mic feedback loop
    this.silentGain = this.inputCtx.createGain();
    this.silentGain.gain.value = 0;

    this.sourceNode.connect(this.processor);
    this.processor.connect(this.silentGain);
    this.silentGain.connect(this.inputCtx.destination);

    this.processor.onaudioprocess = (e) => {
      if (this.stopped || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      if (this.muted) {
        this.callbacks.onMicLevel?.(0);
        return;
      }

      const channel = e.inputBuffer.getChannelData(0);
      let sumSq = 0;
      const step = Math.max(1, Math.floor(channel.length / 256));
      let count = 0;
      for (let i = 0; i < channel.length; i += step) {
        const v = channel[i];
        sumSq += v * v;
        count++;
      }
      const rms = count > 0 ? Math.min(1, Math.sqrt(sumSq / count) * 3.5) : 0;
      this.callbacks.onMicLevel?.(rms);

      // Drop audio frames instead of building runaway latency if mobile network stalls
      if (this.ws.bufferedAmount > MAX_WS_BUFFERED_BYTES) return;

      const pcm16k = resampleFloat32(channel, nativeRate, TARGET_INPUT_RATE);
      const base64 = pcmFloat32ToBase64(pcm16k);
      try {
        this.ws.send(JSON.stringify({ type: 'audio', data: base64 }));
      } catch {
        // ignore transient close race
      }
    };
  }

  switchMode(params: {
    mode: SkyCallMode;
    userName: string;
    memorySummary?: string;
    roomContextSummary?: string;
    personalSummary?: string;
  }) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'switch_mode',
          mode: params.mode,
          userName: params.userName,
          memorySummary: params.memorySummary || '',
          roomContextSummary: params.roomContextSummary || '',
          personalSummary: params.personalSummary || '',
        })
      );
    }
  }

  sendTextHint(text: string) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN && text.trim()) {
      this.ws.send(JSON.stringify({ type: 'text', text: text.trim() }));
    }
  }

  stop() {
    this.stopped = true;
    if (this.readyTimer !== null) {
      window.clearTimeout(this.readyTimer);
      this.readyTimer = null;
    }
    if (this.keepaliveTimer !== null) {
      window.clearInterval(this.keepaliveTimer);
      this.keepaliveTimer = null;
    }
    this.releaseWakeLock();
    this.stopQueuedPlayback();

    try {
      if (this.processor) this.processor.onaudioprocess = null;
      this.processor?.disconnect();
    } catch {
      // ignore
    }
    try {
      this.sourceNode?.disconnect();
    } catch {
      // ignore
    }
    try {
      this.silentGain?.disconnect();
    } catch {
      // ignore
    }
    this.processor = null;
    this.sourceNode = null;
    this.silentGain = null;

    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      this.micStream = null;
    }

    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.onmessage = null;
        this.ws.close(1000, 'Client closed');
      } catch {
        // ignore
      }
      this.ws = null;
    }

    if (this.inputCtx) {
      void this.inputCtx.close().catch(() => {});
      this.inputCtx = null;
    }
    if (this.outputCtx) {
      void this.outputCtx.close().catch(() => {});
      this.outputCtx = null;
    }
    this.callbacks.onMicLevel?.(0);
    this.callbacks.onSpeakerLevel?.(0);
    this.callbacks.onAudioBlocked?.(false);
  }
}
