import {
  AiMessageLink,
  AskSkyProposedAction,
  DebtRelation,
  Expense,
  MemberBalanceSummary,
  RoomMessage,
  ScannedReceiptResult,
} from '../types';
import { formatINR } from '../lib/currency';
import { auth } from '../lib/firebase';
import {
  fetchWithApiFallback,
  hasCustomPublicServerOrigin,
  isHtmlFallbackResponse,
  isNativeOrBundledShell,
  isSleepableFreeHost,
} from './apiBase';
import { refreshPublicServerOriginFromCloud } from './publicServerSync';

export type AskSkyMode = 'fast' | 'deep';

class SkyStreamServerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SkyStreamServerError';
  }
}

export interface AskSkyRoomContext {
  roomName?: string;
  memberNames?: string[];
  totalExpenseINR?: string;
  memberNetBalances?: Array<{ name: string; netLabel: string }>;
  whoOwesWhom?: Array<{ from: string; to: string; amount: string }>;
  recentExpenses?: Array<{ title: string; amount: string; paidBy: string; date: string }>;
  pendingGroceries?: string[];
  jobSummary?: string;
  messSummary?: string;
  personalDuesSummary?: string[];
  insightsSummary?: string;
  memorySummary?: string;
  personalSummary?: string;
}

export interface AskSkyAudioData {
  mimeType: string;
  data: string;
}

export interface AskSkyImageData {
  mimeType: string;
  data: string;
}

export interface StreamAskSkyParams {
  prompt: string;
  mode: AskSkyMode;
  skipCache?: boolean;
  threadTitle: string;
  userName: string;
  todayDate?: string;
  replyToPreview?: string;
  audioData?: AskSkyAudioData;
  imageData?: AskSkyImageData;
  recentMessages?: RoomMessage[];
  roomContext?: AskSkyRoomContext;
  onStatus?: (stage: string) => void;
  onDelta?: (accumulatedText: string, chunk: string) => void;
  onActions?: (actions: AskSkyProposedAction[]) => void;
  signal?: AbortSignal;
}

export interface AskSkyResult {
  fullText: string;
  actions?: AskSkyProposedAction[];
  latencyMs: number;
  mode: AskSkyMode;
}

export function buildLiveRoomContext(params: {
  roomName?: string;
  memberNames: string[];
  totalExpensePaise: number;
  memberBalances: MemberBalanceSummary[];
  debtRelations?: DebtRelation[];
  expenses: Expense[];
  pendingGroceries?: string[];
  jobSummary?: string;
  messSummary?: string;
  personalDuesSummary?: string[];
  insightsSummary?: string;
  memorySummary?: string;
  personalSummary?: string;
}): AskSkyRoomContext {
  return {
    roomName: params.roomName || 'Room Khata',
    memberNames: params.memberNames,
    totalExpenseINR: formatINR(params.totalExpensePaise || 0),
    memberNetBalances: params.memberBalances.map((m) => ({
      name: m.name,
      netLabel:
        m.netBalancePaise >= 0
          ? `+${formatINR(m.netBalancePaise)} (to receive)`
          : `-${formatINR(Math.abs(m.netBalancePaise))} (owes)`,
    })),
    whoOwesWhom: (params.debtRelations || []).map((d) => ({
      from: d.fromName,
      to: d.toName,
      amount: formatINR(d.amountPaise),
    })),
    recentExpenses: params.expenses.slice(0, 6).map((e) => ({
      title: e.title,
      amount: formatINR(e.amountPaise),
      paidBy: e.paidByName,
      date: e.date,
    })),
    pendingGroceries: params.pendingGroceries?.length ? params.pendingGroceries : undefined,
    jobSummary: params.jobSummary || undefined,
    messSummary: params.messSummary || undefined,
    personalDuesSummary: params.personalDuesSummary?.length ? params.personalDuesSummary : undefined,
    insightsSummary: params.insightsSummary || undefined,
    memorySummary: params.memorySummary || undefined,
    personalSummary: params.personalSummary || undefined,
  };
}

export function dataUrlToImageData(dataUrl: string): AskSkyImageData {
  const match = dataUrl.match(/^data:([^;,]+)[^,]*,([\s\S]+)$/);
  if (match) {
    return {
      mimeType: match[1].trim() || 'image/jpeg',
      data: match[2].trim(),
    };
  }
  return { mimeType: 'image/jpeg', data: dataUrl.trim() };
}

export async function blobToAudioData(blob: Blob): Promise<AskSkyAudioData> {
  const baseMime = (blob.type || 'audio/webm').split(';')[0].trim() || 'audio/webm';
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read audio data.'));
    reader.readAsDataURL(blob);
  });
  return { mimeType: baseMime, data };
}

export async function urlToAudioData(
  mediaUrl: string,
  fallbackMime = 'audio/webm'
): Promise<AskSkyAudioData> {
  if (mediaUrl.startsWith('data:')) {
    const match = mediaUrl.match(/^data:([^;,]+)[^,]*,([\s\S]+)$/);
    if (match) {
      return {
        mimeType: match[1].trim() || fallbackMime.split(';')[0],
        data: match[2].trim(),
      };
    }
  }
  const res = await fetch(mediaUrl);
  if (!res.ok) {
    throw new Error('Could not load voice audio for Ask Sky.');
  }
  const blob = await res.blob();
  if (!blob.type && fallbackMime) {
    return blobToAudioData(new Blob([blob], { type: fallbackMime }));
  }
  return blobToAudioData(blob);
}

async function fetchWithTokenRetry(params: {
  apiPaths: string[];
  body: string;
  signal?: AbortSignal;
}): Promise<Response> {
  let idToken = await auth.currentUser?.getIdToken().catch(() => '');
  if (!idToken) {
    throw new Error('Please sign in to use Ask Sky AI.');
  }

  if (isNativeOrBundledShell() && !hasCustomPublicServerOrigin()) {
    await refreshPublicServerOriginFromCloud(2500);
    if (!hasCustomPublicServerOrigin()) {
      const err = new Error(
        'Ask Sky AI abhi private preview mode me hai. Abhi baat karne ke liye "Open in Chrome" dabayein — aur sabhi phones ke APK me direct chalane ke liye app ko Publish karke naya link ek baar Chrome me kholkar login karein.'
      ) as Error & { code?: string };
      err.code = 'NATIVE_PREVIEW_GATE';
      throw err;
    }
  }

  let { response, lastNetworkError } = await fetchWithApiFallback({
    apiPaths: params.apiPaths,
    body: params.body,
    idToken,
    signal: params.signal,
  });

  // Automatically retry on transient network or cold-start 502/503/504 errors
  const isTransientStatus = (res: Response | null) =>
    Boolean(res && (res.status === 502 || res.status === 503 || res.status === 504));
  const canAutoRetry = !isNativeOrBundledShell() || hasCustomPublicServerOrigin();
  const sleepableHost = isSleepableFreeHost();
  const maxRetries = canAutoRetry ? (sleepableHost ? 2 : 1) : 0;
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    if (params.signal?.aborted || (response && !isTransientStatus(response))) break;
    const delayMs = sleepableHost ? 4000 * (attempt + 1) : isNativeOrBundledShell() ? 700 : 350;
    await new Promise((r) => window.setTimeout(r, delayMs));
    if (params.signal?.aborted) break;
    const quickRetry = await fetchWithApiFallback({
      apiPaths: params.apiPaths,
      body: params.body,
      idToken,
      signal: params.signal,
    });
    response = quickRetry.response;
    lastNetworkError = quickRetry.lastNetworkError;
  }

  // Automatically force-refresh expired Firebase ID token once (fixes mobile/PWA wake-up 401s)
  if (response && response.status === 401 && auth.currentUser) {
    const refreshed = await auth.currentUser.getIdToken(true).catch(() => '');
    if (refreshed && refreshed !== idToken) {
      idToken = refreshed;
      const retry = await fetchWithApiFallback({
        apiPaths: params.apiPaths,
        body: params.body,
        idToken,
        signal: params.signal,
      });
      response = retry.response;
      lastNetworkError = retry.lastNetworkError;
    }
  }

  if (!response) {
    if (isNativeOrBundledShell() && !hasCustomPublicServerOrigin()) {
      const err = new Error(
        'Ask Sky AI abhi private preview mode me hai. Abhi baat karne ke liye "Open in Chrome" dabayein — aur sabhi phones ke APK me direct chalane ke liye app ko Publish karke naya link ek baar Chrome me kholkar login karein.'
      ) as Error & { code?: string };
      err.code = 'NATIVE_PREVIEW_GATE';
      throw err;
    }
    if (isNativeOrBundledShell() && hasCustomPublicServerOrigin()) {
      throw new Error(
        'Server abhi wake-up ho raha hai ya internet slow hai. Ek second baad dobara bhejein.'
      );
    }
    const rawMsg = lastNetworkError instanceof Error ? lastNetworkError.message : '';
    throw new Error(
      rawMsg && !rawMsg.toLowerCase().includes('failed to fetch')
        ? rawMsg
        : 'Unable to reach Ask Sky from this device. Check your internet connection or refresh the app.'
    );
  }

  if (isHtmlFallbackResponse(response)) {
    const isPreviewGated = isNativeOrBundledShell() && !hasCustomPublicServerOrigin();
    const err = new Error(
      isPreviewGated
        ? 'Ask Sky AI abhi private preview mode me hai. Abhi baat karne ke liye "Open in Chrome" dabayein — ya app ko Publish karke naya link ek baar Chrome me kholkar login karein.'
        : 'Could not connect to Ask Sky API from this device. Please try again in a moment.'
    ) as Error & { code?: string };
    if (isPreviewGated) err.code = 'NATIVE_PREVIEW_GATE';
    throw err;
  }

  if (!response.ok) {
    let errText =
      response.status === 503
        ? 'Ask Sky AI is temporarily busy or unavailable. Please try again in a moment.'
        : response.status === 404
        ? 'Ask Sky API route could not be reached on this server. Please refresh and try again.'
        : `Ask Sky request failed (${response.status})`;
    let errCode: string | undefined;
    try {
      const json = await response.json();
      if (json?.error) errText = json.error;
      if (json?.code) errCode = json.code;
    } catch {
      // ignore non-JSON error body
    }
    const err = new Error(errText) as Error & { code?: string };
    err.code = errCode;
    throw err;
  }

  return response;
}

export async function streamAskSky(params: StreamAskSkyParams): Promise<AskSkyResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('You appear to be offline. Connect to the internet and try Ask Sky again.');
  }

  const sliceLimit = params.mode === 'fast' ? 5 : 6;
  const localToday = new Date();
  const todayIso =
    params.todayDate ||
    `${localToday.getFullYear()}-${String(localToday.getMonth() + 1).padStart(2, '0')}-${String(
      localToday.getDate()
    ).padStart(2, '0')}`;

  const basePayload = {
    prompt: params.prompt,
    mode: params.mode,
    skipCache: Boolean(params.skipCache),
    threadTitle: params.threadTitle,
    userName: params.userName,
    todayDate: todayIso,
    replyToPreview: params.replyToPreview,
    audioData: params.audioData,
    imageData: params.imageData,
    recentMessages: (params.recentMessages || [])
      .filter((m) => Boolean(m.text))
      .slice(-sliceLimit)
      .map((m) => ({
        senderName: m.isAiResponse ? m.aiSenderName || 'Ask Sky' : m.senderName,
        text: (m.text || '').slice(0, 280),
        isAi: Boolean(m.isAiResponse),
      })),
    roomContext: params.roomContext,
  };

  const response = await fetchWithTokenRetry({
    apiPaths: ['/api/ask-sky', '/api/gemini/ask-sky'],
    body: JSON.stringify({ ...basePayload, stream: true }),
    signal: params.signal,
  });

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('application/json')) {
    const json = (await response.json()) as {
      fullText?: string;
      actions?: AskSkyProposedAction[];
      latencyMs?: number;
      mode?: AskSkyMode;
      error?: string;
    };
    if (json.error) throw new Error(json.error);
    const fullText = (json.fullText || '').trim();
    if (!fullText) throw new Error('Ask Sky returned an empty response. Please try again.');
    params.onDelta?.(fullText, fullText);
    if (Array.isArray(json.actions) && json.actions.length > 0) {
      params.onActions?.(json.actions);
    }
    return {
      fullText,
      actions: json.actions,
      latencyMs: json.latencyMs || 0,
      mode: json.mode || params.mode,
    };
  }

  let accumulated = '';
  let latestActions: AskSkyProposedAction[] | undefined;
  let finalResult: AskSkyResult | null = null;

  const processEventBlock = (block: string) => {
    const dataLines = block
      .split(/\r?\n/)
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.slice(5).trim());
    if (dataLines.length === 0) return;

    const rawJson = dataLines.join('\n').trim();
    if (!rawJson) return;

    let evt: {
      type: 'status' | 'delta' | 'actions' | 'done' | 'error';
      stage?: string;
      text?: string;
      fullText?: string;
      actions?: AskSkyProposedAction[];
      latencyMs?: number;
      mode?: AskSkyMode;
      message?: string;
    };
    try {
      evt = JSON.parse(rawJson);
    } catch {
      return;
    }

    if (evt.type === 'status' && evt.stage) {
      params.onStatus?.(evt.stage);
    } else if (evt.type === 'delta' && evt.text) {
      accumulated += evt.text;
      params.onDelta?.(accumulated, evt.text);
    } else if (evt.type === 'actions' && Array.isArray(evt.actions)) {
      latestActions = evt.actions;
      params.onActions?.(evt.actions);
    } else if (evt.type === 'done') {
      const doneActions = Array.isArray(evt.actions) ? evt.actions : latestActions;
      finalResult = {
        fullText: (evt.fullText || accumulated).trim(),
        actions: doneActions,
        latencyMs: evt.latencyMs || 0,
        mode: evt.mode || params.mode,
      };
    } else if (evt.type === 'error') {
      throw new SkyStreamServerError(evt.message || 'Ask Sky failed to respond.');
    }
  };

  try {
    if (response.body && typeof response.body.getReader === 'function') {
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split(/\r?\n\r?\n/);
        buffer = parts.pop() || '';

        for (const part of parts) {
          processEventBlock(part);
        }
      }
      buffer += decoder.decode();
      if (buffer.trim()) {
        for (const part of buffer.split(/\r?\n\r?\n/)) {
          processEventBlock(part);
        }
      }
    } else {
      // Fallback for older mobile WebViews lacking ReadableStream
      const rawText = await response.text();
      for (const part of rawText.split(/\r?\n\r?\n/)) {
        processEventBlock(part);
      }
    }
  } catch (streamErr: unknown) {
    if (streamErr instanceof Error && streamErr.name === 'AbortError') {
      throw streamErr;
    }
    // If stream failed or returned an early server error before any tokens, retry once in unary JSON mode
    if (!accumulated.trim() && !finalResult && !params.signal?.aborted) {
      try {
        const jsonRes = await fetchWithTokenRetry({
          apiPaths: ['/api/ask-sky', '/api/gemini/ask-sky'],
          body: JSON.stringify({ ...basePayload, stream: false }),
          signal: params.signal,
        });
        const json = (await jsonRes.json()) as {
          fullText?: string;
          actions?: AskSkyProposedAction[];
          latencyMs?: number;
          mode?: AskSkyMode;
          error?: string;
        };
        const fallbackText = (json.fullText || '').trim();
        if (!json.error && fallbackText) {
          params.onDelta?.(fallbackText, fallbackText);
          if (Array.isArray(json.actions) && json.actions.length > 0) {
            params.onActions?.(json.actions);
          }
          return {
            fullText: fallbackText,
            actions: json.actions,
            latencyMs: json.latencyMs || 0,
            mode: json.mode || params.mode,
          };
        }
      } catch {
        // fall through and rethrow original error
      }
    }
    throw streamErr;
  }

  if (finalResult) return finalResult;
  if (accumulated.trim()) {
    return {
      fullText: accumulated.trim(),
      actions: latestActions,
      latencyMs: 0,
      mode: params.mode,
    };
  }

  // Last-resort unary fallback if stream closed silently without chunks
  if (!params.signal?.aborted) {
    const jsonRes = await fetchWithTokenRetry({
      apiPaths: ['/api/ask-sky', '/api/gemini/ask-sky'],
      body: JSON.stringify({ ...basePayload, stream: false }),
      signal: params.signal,
    });
    const json = (await jsonRes.json()) as {
      fullText?: string;
      actions?: AskSkyProposedAction[];
      latencyMs?: number;
      mode?: AskSkyMode;
      error?: string;
    };
    const fallbackText = (json.fullText || '').trim();
    if (fallbackText) {
      params.onDelta?.(fallbackText, fallbackText);
      return {
        fullText: fallbackText,
        actions: json.actions,
        latencyMs: json.latencyMs || 0,
        mode: json.mode || params.mode,
      };
    }
  }

  throw new Error('Ask Sky returned an empty response. Please try again.');
}

export async function scanReceiptWithSky(params: {
  imageDataUrl: string;
  todayDate?: string;
  signal?: AbortSignal;
}): Promise<{ receipt: ScannedReceiptResult; latencyMs: number }> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('You appear to be offline. Connect to the internet to scan receipts.');
  }

  const { mimeType, data } = dataUrlToImageData(params.imageDataUrl);
  const localToday = new Date();
  const todayDate =
    params.todayDate ||
    `${localToday.getFullYear()}-${String(localToday.getMonth() + 1).padStart(2, '0')}-${String(
      localToday.getDate()
    ).padStart(2, '0')}`;

  const response = await fetchWithTokenRetry({
    apiPaths: ['/api/scan-receipt', '/api/gemini/scan-receipt'],
    body: JSON.stringify({
      imageBase64: data,
      mimeType,
      todayDate,
    }),
    signal: params.signal,
  });

  const json = (await response.json()) as {
    ok?: boolean;
    receipt?: ScannedReceiptResult;
    latencyMs?: number;
    error?: string;
  };
  if (json.error || !json.receipt) {
    throw new Error(json.error || 'Could not extract details from this receipt image.');
  }
  return {
    receipt: json.receipt,
    latencyMs: json.latencyMs || 0,
  };
}

export type AskSkyVoiceName = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

export interface AskSkyVoiceSynthResult {
  blob: Blob;
  durationSec: number;
  waveform: number[];
  spokenText: string;
  latencyMs: number;
}

export function detectVoiceReplyRequest(text: string): boolean {
  const q = text.toLowerCase();
  return /\b(voice\s*(me|mein|note|message|msg|reply)|audio\s*(me|mein|note|message|reply)|bol\s*ke\s*(btao|batao|sunao|bolo)|bolkar|awa?z\s*(me|mein)|speak\s+(it|this|back)|send\s+voice)\b/i.test(
    q
  );
}

export function inferAppLinksForPrompt(prompt: string, replyText = ''): AiMessageLink[] {
  const haystack = `${prompt} ${replyText}`.toLowerCase();
  const candidates: Array<{ pattern: RegExp; link: AiMessageLink }> = [
    {
      pattern: /\b(job|duty|shift|overtime|\bot\b|attendance|haziri|present|absent|salary|regular)\b/i,
      link: { label: 'Open Job Regular', targetTab: 'job' },
    },
    {
      pattern: /\b(mess|meal|khana|tiffin|lunch|dinner|breakfast|fast|vrat)\b/i,
      link: { label: 'Open Mess Meals', targetTab: 'mess' },
    },
    {
      pattern: /\b(expense|kharcha|khata|bill|spend|spent|paisa|budget)\b/i,
      link: { label: 'Open Room Khata', targetTab: 'khata' },
    },
    {
      pattern: /\b(settle|settlement|owe|owes|hisab|hisaab|baaki|baki)\b/i,
      link: { label: 'Open Settlements', targetTab: 'settlements' },
    },
    {
      pattern: /\b(udhar|udhaar|personal\s*due|borrow|lent|lender)\b/i,
      link: { label: 'Open 1-on-1 Dues', targetTab: 'personal_dues' },
    },
    {
      pattern: /\b(grocery|ration|sabzi|doodh|milk|atta|list|market|kitchen)\b/i,
      link: { label: 'Open Grocery List', targetTab: 'grocery' },
    },
    {
      pattern: /\b(notice|wifi|wi-fi|landlord|makan\s*malik|rule|board|bijli)\b/i,
      link: { label: 'Open Notice Board', targetTab: 'notices' },
    },
    {
      pattern: /\b(report|pdf|csv|export|monthly\s*summary)\b/i,
      link: { label: 'Open Reports', targetTab: 'reports' },
    },
  ];

  const matched: AiMessageLink[] = [];
  const seenTabs = new Set<string>();
  for (const entry of candidates) {
    if (entry.pattern.test(haystack) && entry.link.targetTab && !seenTabs.has(entry.link.targetTab)) {
      seenTabs.add(entry.link.targetTab);
      matched.push(entry.link);
      if (matched.length >= 2) break;
    }
  }
  return matched;
}

function parseWavDurationAndWaveform(bytes: Uint8Array): { durationSec: number; waveform: number[] } {
  const defaultWave = Array.from({ length: 24 }, (_, idx) =>
    Number((0.32 + Math.abs(Math.sin(idx * 0.7)) * 0.45).toFixed(2))
  );
  if (bytes.length < 44) {
    return { durationSec: 3, waveform: defaultWave };
  }

  try {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const sampleRate = view.getUint32(24, true) || 24000;
    const byteRate = view.getUint32(28, true) || sampleRate * 2;

    // Locate 'data' chunk offset robustly
    let dataOffset = 44;
    let dataSize = bytes.length - 44;
    let offset = 12;
    while (offset + 8 <= bytes.length) {
      const chunkId = String.fromCharCode(
        bytes[offset],
        bytes[offset + 1],
        bytes[offset + 2],
        bytes[offset + 3]
      );
      const chunkSize = view.getUint32(offset + 4, true);
      if (chunkId === 'data') {
        dataOffset = offset + 8;
        dataSize = Math.min(chunkSize, bytes.length - dataOffset);
        break;
      }
      offset += 8 + chunkSize + (chunkSize % 2);
    }

    const durationSec = Math.max(1, Math.round(dataSize / Math.max(1, byteRate)));
    const totalSamples = Math.floor(dataSize / 2);
    if (totalSamples < 24) {
      return { durationSec, waveform: defaultWave };
    }

    const bars = 24;
    const step = Math.max(1, Math.floor(totalSamples / bars));
    const waveform: number[] = [];
    for (let b = 0; b < bars; b++) {
      const startSample = b * step;
      const stride = Math.max(1, Math.floor(step / 16));
      let peak = 0;
      for (let s = 0; s < step; s += stride) {
        const byteIdx = dataOffset + (startSample + s) * 2;
        if (byteIdx + 1 >= bytes.length) break;
        const val = Math.abs(view.getInt16(byteIdx, true)) / 32768;
        if (val > peak) peak = val;
      }
      waveform.push(Number(Math.min(0.95, Math.max(0.2, peak * 1.15)).toFixed(2)));
    }
    return { durationSec, waveform };
  } catch {
    return { durationSec: 4, waveform: defaultWave };
  }
}

export async function synthesizeAskSkyVoice(params: {
  text: string;
  voiceName?: AskSkyVoiceName;
  signal?: AbortSignal;
}): Promise<AskSkyVoiceSynthResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('You appear to be offline. Connect to the internet to generate AI voice notes.');
  }

  const payload = JSON.stringify({
    ttsMode: true,
    text: params.text.trim(),
    voiceName: params.voiceName || 'Kore',
  });

  const response = await fetchWithTokenRetry({
    apiPaths: ['/api/ask-sky-tts', '/api/gemini/ask-sky-tts', '/api/ask-sky'],
    body: payload,
    signal: params.signal,
  });

  const data = (await response.json()) as {
    audioBase64?: string;
    mimeType?: string;
    spokenText?: string;
    latencyMs?: number;
  };

  if (!data.audioBase64) {
    throw new Error('Ask Sky Voice returned empty audio data.');
  }

  const binaryStr = atob(data.audioBase64);
  const bytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }

  const mimeType = data.mimeType || 'audio/wav';
  const blob = new Blob([bytes], { type: mimeType });
  const { durationSec, waveform } = parseWavDurationAndWaveform(bytes);

  return {
    blob,
    durationSec,
    waveform,
    spokenText: data.spokenText || params.text,
    latencyMs: data.latencyMs || 0,
  };
}
