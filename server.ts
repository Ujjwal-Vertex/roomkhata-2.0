import 'dotenv/config';
import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, LiveServerMessage, Modality, ThinkingLevel, Type } from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const distPath = path.join(__dirname, 'dist');
const isProd = process.env.NODE_ENV === 'production';

interface FirebaseAppletConfig {
  projectId?: string;
  apiKey?: string;
  firestoreDatabaseId?: string;
}

let firebaseAppletConfig: FirebaseAppletConfig = {};
try {
  const cfgPath = path.join(__dirname, 'firebase-applet-config.json');
  firebaseAppletConfig = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as FirebaseAppletConfig;
} catch (cfgErr) {
  console.warn('Could not load firebase-applet-config.json on server:', cfgErr);
}

const ADMIN_ALLOWED_EMAIL = 'ujjwalkumartripathi@gmail.com';
const ADMIN_SESSION_SECRET =
  (process.env.ADMIN_SESSION_SECRET || '').trim() ||
  crypto.randomBytes(32).toString('hex');

interface AdminAuditLogEntry {
  id: string;
  timestamp: string;
  attemptedUsername: string;
  status: 'SUCCESS' | 'FAILED';
  reason: string;
  userAgent: string;
  ip: string;
}

const adminAuditLogs: AdminAuditLogEntry[] = [];
function appendAdminAuditLog(entry: Omit<AdminAuditLogEntry, 'id' | 'timestamp'>) {
  adminAuditLogs.unshift({
    ...entry,
    id: `srv_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
  });
  if (adminAuditLogs.length > 150) {
    adminAuditLogs.length = 150;
  }
}

function sha256Hex(val: string): string {
  return crypto.createHash('sha256').update(val).digest('hex');
}

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = crypto.createHash('sha256').update(a).digest();
  const bufB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(bufA, bufB);
}

function signAdminSessionToken(username: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: username,
      iat: Date.now(),
      exp: Date.now() + 12 * 60 * 60 * 1000,
      jti: crypto.randomBytes(8).toString('hex'),
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', ADMIN_SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminSessionToken(token: string): { valid: boolean; username?: string } {
  if (!token || !token.includes('.')) return { valid: false };
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return { valid: false };
  const expectedSig = crypto
    .createHmac('sha256', ADMIN_SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  if (!timingSafeMatch(sig, expectedSig)) return { valid: false };
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: string;
      exp?: number;
    };
    if (!decoded.exp || decoded.exp < Date.now()) return { valid: false };
    return { valid: true, username: decoded.sub || 'Admin' };
  } catch {
    return { valid: false };
  }
}

// Security Headers (preserving AI Studio iframe compatibility — do NOT set X-Frame-Options: DENY)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
  next();
});

// Scoped JSON parsers: 12mb exclusively for AI audio/chat routes, 1mb everywhere else
const standardJsonParser = express.json({ limit: '1mb' });
const aiJsonParser = express.json({ limit: '12mb' });

app.use((req, res, next) => {
  if (
    req.path.startsWith('/api/ask-sky') ||
    req.path.startsWith('/api/gemini/ask-sky') ||
    req.path.startsWith('/api/scan-receipt') ||
    req.path.startsWith('/api/gemini/scan-receipt')
  ) {
    return aiJsonParser(req, res, next);
  }
  return standardJsonParser(req, res, next);
});

// Sliding-window Rate Limiter
const rateWindows = new Map<string, number[]>();
function checkRateLimit(key: string, maxReq: number, windowMs: number): boolean {
  const now = Date.now();
  const cutoff = now - windowMs;
  const list = (rateWindows.get(key) || []).filter((t) => t > cutoff);
  if (list.length >= maxReq) {
    rateWindows.set(key, list);
    return false;
  }
  list.push(now);
  rateWindows.set(key, list);
  if (rateWindows.size > 2000) {
    for (const [k, v] of rateWindows) {
      if (v.length === 0 || v[v.length - 1] < cutoff) {
        rateWindows.delete(k);
      }
    }
  }
  return true;
}

function getClientIp(req: express.Request): string {
  const xf = req.headers['x-forwarded-for'];
  if (typeof xf === 'string' && xf.length > 0) {
    return xf.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function isAllowedOrigin(origin: string | undefined, requestHost?: string): boolean {
  if (!origin) return false;
  try {
    const parsed = new URL(origin);
    const h = parsed.hostname.toLowerCase();
    const cleanReqHost = (requestHost || '').split(',')[0].trim().toLowerCase();
    if (
      cleanReqHost &&
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      (parsed.host.toLowerCase() === cleanReqHost || h === cleanReqHost.replace(/:\d+$/, ''))
    ) {
      return true;
    }
    if (
      parsed.protocol === 'capacitor:' ||
      parsed.protocol === 'ionic:' ||
      h.endsWith('.run.app') ||
      h.endsWith('.web.app') ||
      h.endsWith('.firebaseapp.com') ||
      h.endsWith('.netlify.app') ||
      h.endsWith('.vercel.app') ||
      h.endsWith('.onrender.com') ||
      h.endsWith('.koyeb.app') ||
      h.endsWith('.hf.space') ||
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h === '[::1]' ||
      h.startsWith('192.168.') ||
      h.startsWith('10.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)
    ) {
      return true;
    }
    const extraOrigins = (process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return extraOrigins.includes(origin);
  } catch {
    return false;
  }
}

// Allow cross-device / Capacitor WebView / PWA requests to /api/* cleanly + global API rate limiting
app.use('/api', (req, res, next) => {
  if (req.url.startsWith('/api/')) {
    req.url = req.url.slice(4);
  }
  if (req.url.length > 1 && req.url.endsWith('/')) {
    req.url = req.url.slice(0, -1);
  }

  const origin = req.headers.origin;
  const reqHost = String(req.headers['x-forwarded-host'] || req.headers.host || '');
  if (isAllowedOrigin(origin, reqHost)) {
    res.setHeader('Access-Control-Allow-Origin', origin!);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const ip = getClientIp(req);
  if (!checkRateLimit(`api:${ip}`, 100, 60_000)) {
    res.status(429).json({ error: 'Too many API requests. Please wait a moment.' });
    return;
  }

  next();
});

// Health check endpoints
app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', time: new Date().toISOString() });
});

app.get('/api/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    version: '3.4.0',
    aiConfigured: Boolean(process.env.GEMINI_API_KEY),
    time: new Date().toISOString(),
  });
});

// Server-side Admin Control Portal Auth & Audit Logs
app.post('/api/admin/login', async (req, res) => {
  const ip = getClientIp(req);
  const ua = String(req.headers['user-agent'] || 'Unknown').slice(0, 180);

  if (!checkRateLimit(`admin-login:${ip}`, 10, 15 * 60_000)) {
    appendAdminAuditLog({
      attemptedUsername: 'rate-limited',
      status: 'FAILED',
      reason: 'Rate limit exceeded (brute-force protection triggered)',
      userAgent: ua,
      ip,
    });
    res.status(429).json({
      ok: false,
      error: 'Too many failed admin attempts. Please wait 15 minutes.',
    });
    return;
  }

  const body = (req.body || {}) as {
    username?: string;
    password?: string;
    firebaseIdToken?: string;
  };

  // Path A: Verified Google Admin Firebase ID Token
  if (body.firebaseIdToken && firebaseAppletConfig.apiKey) {
    try {
      const authRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
          firebaseAppletConfig.apiKey
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken: body.firebaseIdToken }),
        }
      );
      if (authRes.ok) {
        const data = (await authRes.json()) as {
          users?: Array<{ email?: string; emailVerified?: boolean; localId?: string }>;
        };
        const u = data.users?.[0];
        if (
          u?.email?.toLowerCase() === ADMIN_ALLOWED_EMAIL &&
          u?.emailVerified === true
        ) {
          const token = signAdminSessionToken(u.email);
          appendAdminAuditLog({
            attemptedUsername: u.email,
            status: 'SUCCESS',
            reason: 'Verified Google Admin Firebase authentication',
            userAgent: ua,
            ip,
          });
          res.status(200).json({ ok: true, token, username: u.email });
          return;
        }
      }
      appendAdminAuditLog({
        attemptedUsername: 'firebase-sso',
        status: 'FAILED',
        reason: 'Firebase token is not verified Admin email',
        userAgent: ua,
        ip,
      });
      res.status(403).json({
        ok: false,
        error: 'Signed-in account does not have verified Master Admin privileges.',
      });
      return;
    } catch {
      res.status(500).json({ ok: false, error: 'Could not verify Google Admin session.' });
      return;
    }
  }

  // Path B: Server-configured ADMIN_PANEL_USERNAME + ADMIN_PANEL_PASSWORD
  const envUser = (process.env.ADMIN_PANEL_USERNAME || '').trim();
  const envPass = process.env.ADMIN_PANEL_PASSWORD || '';
  const username = String(body.username || '').trim();
  const password = String(body.password || '');

  if (!envUser || !envPass) {
    appendAdminAuditLog({
      attemptedUsername: username || 'unconfigured',
      status: 'FAILED',
      reason: 'Password login disabled until server ADMIN_PANEL_USERNAME / ADMIN_PANEL_PASSWORD secrets are set',
      userAgent: ua,
      ip,
    });
    res.status(503).json({
      ok: false,
      error:
        'Password login requires server ADMIN_PANEL_USERNAME & ADMIN_PANEL_PASSWORD secrets, or sign in via Verified Google Admin account.',
    });
    return;
  }

  if (username && password && timingSafeMatch(username, envUser) && timingSafeMatch(password, envPass)) {
    const token = signAdminSessionToken(envUser);
    appendAdminAuditLog({
      attemptedUsername: envUser,
      status: 'SUCCESS',
      reason: 'Server credential verification passed',
      userAgent: ua,
      ip,
    });
    res.status(200).json({ ok: true, token, username: envUser });
    return;
  }

  appendAdminAuditLog({
    attemptedUsername: username || 'blank',
    status: 'FAILED',
    reason: 'Invalid administrative username or password attempt',
    userAgent: ua,
    ip,
  });
  res.status(401).json({
    ok: false,
    error: 'Invalid Admin Name or Password. Attempt recorded in security audit.',
  });
});

app.post('/api/admin/verify', (req, res) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const verified = verifyAdminSessionToken(token);
  if (!verified.valid) {
    res.status(401).json({ ok: false });
    return;
  }
  res.status(200).json({ ok: true, username: verified.username });
});

app.get('/api/admin/logs', (req, res) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!verifyAdminSessionToken(token).valid) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  res.status(200).json({ logs: adminAuditLogs });
});

app.delete('/api/admin/logs', (req, res) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!verifyAdminSessionToken(token).valid) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  adminAuditLogs.length = 0;
  res.status(200).json({ ok: true });
});

interface AskSkyRequestBody {
  prompt?: string;
  mode?: 'fast' | 'deep';
  stream?: boolean;
  skipCache?: boolean;
  threadTitle?: string;
  userName?: string;
  todayDate?: string;
  replyToPreview?: string;
  audioData?: {
    mimeType: string;
    data: string;
  };
  imageData?: {
    mimeType: string;
    data: string;
  };
  recentMessages?: Array<{
    senderName: string;
    text: string;
    isAi?: boolean;
  }>;
  roomContext?: {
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
  };
}

interface AskSkyProposedActionServer {
  id: string;
  type: 'add_expense' | 'add_settlement' | 'mark_attendance' | 'mark_mess' | 'add_grocery' | 'send_reminder';
  label: string;
  title?: string;
  amountRupees?: number;
  category?: string;
  paidByName?: string;
  splitMode?: 'all' | 'custom';
  splitMemberNames?: string[];
  fromName?: string;
  toName?: string;
  memberName?: string;
  date?: string;
  attendanceStatus?: 'P' | 'A' | 'L' | 'WO';
  workingHours?: number;
  otHours?: number;
  messStatus?: 'P' | 'A' | 'FAST';
  reason?: string;
  groceryItems?: Array<{ name: string; quantity?: string; category?: string }>;
  reminderMessage?: string;
  notes?: string;
}

let cachedAiClient: { apiKey: string; client: GoogleGenAI } | null = null;
function getGeminiClient(apiKey: string): GoogleGenAI {
  if (cachedAiClient && cachedAiClient.apiKey === apiKey) {
    return cachedAiClient.client;
  }
  const client = new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 22_000,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  cachedAiClient = { apiKey, client };
  return client;
}

let cachedAiBetaClient: { apiKey: string; client: GoogleGenAI } | null = null;
function getGeminiBetaClient(apiKey: string): GoogleGenAI {
  if (cachedAiBetaClient && cachedAiBetaClient.apiKey === apiKey) {
    return cachedAiBetaClient.client;
  }
  const client = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      timeout: 22_000,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  cachedAiBetaClient = { apiKey, client };
  return client;
}

let cachedAiLiveClient: { apiKey: string; client: GoogleGenAI } | null = null;
function getGeminiLiveClient(apiKey: string): GoogleGenAI {
  if (cachedAiLiveClient && cachedAiLiveClient.apiKey === apiKey) {
    return cachedAiLiveClient.client;
  }
  const client = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  cachedAiLiveClient = { apiKey, client };
  return client;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error(`${label} timed out after ${ms}ms`));
      }
    }, ms);
    promise.then(
      (value) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(value);
        }
      },
      (err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(err);
        }
      }
    );
  });
}

function stripJsonCodeFences(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function isRetryableGeminiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  return (
    msg.includes('500') ||
    msg.includes('502') ||
    msg.includes('503') ||
    msg.includes('504') ||
    msg.includes('UNAVAILABLE') ||
    lower.includes('internal') ||
    lower.includes('overloaded') ||
    lower.includes('high demand') ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('404') ||
    msg.includes('NOT_FOUND') ||
    lower.includes('not found') ||
    lower.includes('thinking') ||
    lower.includes('timed out') ||
    lower.includes('timeout') ||
    msg.includes('DEADLINE_EXCEEDED') ||
    msg.includes('ECONNRESET') ||
    lower.includes('socket') ||
    lower.includes('aborted') ||
    lower.includes('fetch failed')
  );
}

// Performance caches: bounded UID token cache + 45s AI response cache
const uidVerifyCache = new Map<string, { uid: string; expMs: number }>();
const aiResponseCache = new Map<string, { fullText: string; expMs: number }>();

function decodeJwtExpMs(token: string): number {
  try {
    const parts = token.split('.');
    if (parts.length < 2) return Date.now() + 60_000;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
      exp?: number;
    };
    if (typeof payload.exp === 'number' && Number.isFinite(payload.exp)) {
      return payload.exp * 1000 - 5_000;
    }
  } catch {
    // ignore malformed JWT
  }
  return Date.now() + 60_000;
}

async function verifyUserAuth(
  idToken: string
): Promise<
  | { ok: true; uid: string }
  | { ok: false; status: number; code: string; error: string }
> {
  const apiKey = firebaseAppletConfig.apiKey;
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      code: 'CONFIG_UNAVAILABLE',
      error: 'Authentication is not configured on this server.',
    };
  }

  const tokenHash = sha256Hex(idToken);
  const cachedAuth = uidVerifyCache.get(tokenHash);
  if (cachedAuth && cachedAuth.expMs > Date.now()) {
    return { ok: true, uid: cachedAuth.uid };
  }

  try {
    const authRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(6500),
      }
    );
    if (!authRes.ok) {
      uidVerifyCache.delete(tokenHash);
      return {
        ok: false,
        status: 401,
        code: 'AUTH_INVALID',
        error: 'Session expired. Refreshing sign-in — please retry.',
      };
    }
    const authData = (await authRes.json()) as { users?: Array<{ localId?: string }> };
    const uid = authData?.users?.[0]?.localId || '';
    if (!uid) {
      return {
        ok: false,
        status: 401,
        code: 'AUTH_INVALID',
        error: 'Please sign in to use Ask Sky AI.',
      };
    }
    const boundedExp = Math.min(Date.now() + 5 * 60_000, decodeJwtExpMs(idToken));
    if (boundedExp > Date.now()) {
      uidVerifyCache.set(tokenHash, { uid, expMs: boundedExp });
      if (uidVerifyCache.size > 1500) uidVerifyCache.clear();
    }
    return { ok: true, uid };
  } catch {
    return {
      ok: false,
      status: 401,
      code: 'AUTH_FAILED',
      error: 'Could not verify your session right now. Please try again.',
    };
  }
}

function normalizeAudioMimeType(rawMime?: string): string {
  const clean = (rawMime || 'audio/webm').split(';')[0].trim().toLowerCase();
  if (clean === 'audio/x-m4a' || clean === 'audio/m4a') return 'audio/mp4';
  if (clean === 'audio/x-wav' || clean === 'audio/wave') return 'audio/wav';
  return clean || 'audio/webm';
}

function normalizeImageMimeType(rawMime?: string): string {
  const clean = (rawMime || 'image/jpeg').split(';')[0].trim().toLowerCase();
  if (clean === 'image/jpg') return 'image/jpeg';
  if (clean === 'image/png' || clean === 'image/webp' || clean === 'image/jpeg' || clean === 'image/heic') {
    return clean;
  }
  return 'image/jpeg';
}

function buildAskSkySystemInstruction(mode: 'fast' | 'deep'): string {
  const modeRule =
    mode === 'fast'
      ? 'FAST MODE: Give the direct answer on line 1 (no filler greeting), followed by 2-4 crisp `- ` bullets. Keep under 120 words unless calculation requires more.'
      : 'DEEP THINK MODE: Verify every calculation step-by-step: 1-line **Summary**, clear bulleted/numbered breakdown, and bold **Total / Next Step**.';

  return [
    'You are "Ask Sky" — the smart roommate AI assistant inside Room Khata Messenger.',
    'Help roommates with shared room expenses, fair splits, who-owes-whom settlements, 1-on-1 personal dues (udhar), Job & Shifts attendance/OT/salary, Mess meals, groceries, bill receipts, and polite reminders.',
    'VOICE & BILL IMAGES: Understand English, Hindi, and Hinglish voice notes directly, and extract accurate INR amounts/merchants from attached bill or UPI screenshots.',
    'ACTION CONFIRMATION: When the user asks to log/add an expense, settlement, job shift, mess meal, grocery item, or room reminder, summarize the exact details clearly and tell them to tap the 1-tap Save card below.',
    modeRule,
    'STYLE: Bold `**₹ amounts**`, member names, and totals. Mirror the user language naturally (English / Hindi / Hinglish).',
    'GROUNDING: Cite only figures, names, and items present in [LEDGER], attached media, or the conversation. Never invent numbers.',
  ].join('\n');
}

function buildAskSkyPrompt(body: AskSkyRequestBody, mode: 'fast' | 'deep'): string {
  const sections: string[] = [];
  const todayIso = body.todayDate || new Date().toISOString().slice(0, 10);

  if (body.roomContext) {
    const rc = body.roomContext;
    const ctx: string[] = [`Today: ${todayIso}`];
    if (rc.roomName) ctx.push(`Room: ${rc.roomName}`);
    if (rc.memberNames?.length) {
      ctx.push(`Members(${rc.memberNames.length}): ${rc.memberNames.join(', ')}`);
    }
    if (rc.totalExpenseINR) ctx.push(`TotalSpent: ${rc.totalExpenseINR}`);
    if (rc.memberNetBalances?.length) {
      ctx.push(`Nets: ${rc.memberNetBalances.map((m) => `${m.name}=${m.netLabel}`).join(' | ')}`);
    }
    if (rc.whoOwesWhom?.length) {
      ctx.push(`Dues: ${rc.whoOwesWhom.map((d) => `${d.from}->${d.to} ${d.amount}`).join('; ')}`);
    }
    if (rc.recentExpenses?.length) {
      const limitCount = mode === 'fast' ? 6 : 12;
      ctx.push(
        `Recent: ${rc.recentExpenses
          .slice(0, limitCount)
          .map((e) => `${e.date} ${e.title} ${e.amount} (${e.paidBy})`)
          .join('; ')}`
      );
    }
    if (rc.jobSummary) ctx.push(`JobRegular: ${rc.jobSummary}`);
    if (rc.messSummary) ctx.push(`MessMeals: ${rc.messSummary}`);
    if (rc.personalDuesSummary?.length) {
      ctx.push(`PersonalDues: ${rc.personalDuesSummary.slice(0, 8).join('; ')}`);
    }
    if (rc.pendingGroceries?.length) {
      ctx.push(`PendingGroceries: ${rc.pendingGroceries.slice(0, 10).join(', ')}`);
    }
    if (rc.insightsSummary) {
      ctx.push(`Insights: ${rc.insightsSummary}`);
    }
    if (rc.personalSummary) {
      ctx.push(`PersonalVault: ${rc.personalSummary.slice(0, 800)}`);
    }
    if (rc.memorySummary) {
      ctx.push(`KnownMemories: ${rc.memorySummary.slice(0, 1600)}`);
    }
    if (ctx.length > 0) {
      sections.push(`[LEDGER]\n${ctx.join('\n')}`);
    }
  }

  if (body.recentMessages && body.recentMessages.length > 0) {
    const sliceLimit = mode === 'fast' ? 4 : 6;
    const chatLines = body.recentMessages
      .slice(-sliceLimit)
      .map((m) => `${m.isAi ? 'Sky' : m.senderName}: ${m.text.slice(0, 260)}`);
    sections.push(`[CHAT:${body.threadTitle || 'Room'}]\n${chatLines.join('\n')}`);
  }

  if (body.replyToPreview) {
    sections.push(`[REPLY_TO] ${body.replyToPreview.slice(0, 220)}`);
  }

  sections.push(`[Q:${body.userName || 'Member'}] ${(body.prompt || '').trim()}`);
  return sections.join('\n\n');
}

function shouldAttemptActionExtraction(
  prompt: string,
  hasAudio: boolean,
  hasImage: boolean
): boolean {
  if (hasImage || hasAudio) return true;
  const q = prompt.toLowerCase();
  if (!q) return false;
  return /\b(add|log|save|record|split|divide|baat|bant|kharcha|expense|bill|paid|pay|diya|diye|settle|settled|chukaya|mark|duty|shift|overtime|\bot\b|present|absent|leave|weekly\s*off|mess|khana|band|fast|vrat|grocery|groceries|ration|sabzi|milk|doodh|atta|list|remind|reminder|notice|bhej|daal|dal|likh|kardo|kar\s*do|kro)\b/i.test(
    q
  );
}

async function extractAskSkyActions(params: {
  ai: GoogleGenAI;
  prompt: string;
  body: AskSkyRequestBody;
  audioPart?: { inlineData: { mimeType: string; data: string } };
  imagePart?: { inlineData: { mimeType: string; data: string } };
}): Promise<AskSkyProposedActionServer[]> {
  const { ai, prompt, body, audioPart, imagePart } = params;
  const todayIso = body.todayDate || new Date().toISOString().slice(0, 10);
  const membersStr = (body.roomContext?.memberNames || []).join(', ') || body.userName || 'Member';
  const currentMember = body.userName || 'Member';

  const instruction = [
    `You extract executable Room Khata actions ONLY when the user clearly intends to record/modify something or attached a bill/UPI receipt.`,
    `Today's date: ${todayIso}. Current user: ${currentMember}. Room members: ${membersStr}.`,
    `If the user is only asking a question or summary (not adding/marking/settling/reminding), return { "actions": [] }.`,
    `For expense: actionType="add_expense", set title, amountRupees (>0), category (Gas|Milk|Electricity|Water|Food|Rent|Internet|Groceries|Other), paidByName (default ${currentMember}), splitMode ("all" or "custom"), splitMemberNames, date (${todayIso} unless specified).`,
    `For settlement payment: actionType="add_settlement", set fromName, toName, amountRupees (>0), date, note.`,
    `For job shift: actionType="mark_attendance", set memberName (default ${currentMember}), date, attendanceStatus (P|A|L|WO), workingHours (number e.g. 8 or 12), otHours (number).`,
    `For mess meal: actionType="mark_mess", set memberName (default ${currentMember}), date, messStatus (P|A|FAST), reason.`,
    `For grocery items: actionType="add_grocery", set groceryItems array [{ name, quantity, category (Ration|Vegetables|Dairy|Cleaning|Spices|Other) }].`,
    `For group chat reminder: actionType="send_reminder", set title, reminderMessage (polite concise message for group chat).`,
    `Always populate a concise human-friendly "label" (max 45 chars).`,
  ].join('\n');

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  if (audioPart) parts.push(audioPart);
  if (imagePart) parts.push(imagePart);
  parts.push({ text: `${instruction}\n\nUser input: ${prompt}` });

  try {
    const res = await withTimeout(
      ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: { parts },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          maxOutputTokens: 650,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              actions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    actionType: {
                      type: Type.STRING,
                      description:
                        'One of: add_expense, add_settlement, mark_attendance, mark_mess, add_grocery, send_reminder',
                    },
                    label: { type: Type.STRING },
                    title: { type: Type.STRING },
                    amountRupees: { type: Type.NUMBER },
                    category: { type: Type.STRING },
                    paidByName: { type: Type.STRING },
                    splitMode: { type: Type.STRING },
                    splitMemberNames: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    fromName: { type: Type.STRING },
                    toName: { type: Type.STRING },
                    memberName: { type: Type.STRING },
                    date: { type: Type.STRING },
                    attendanceStatus: { type: Type.STRING },
                    workingHours: { type: Type.NUMBER },
                    otHours: { type: Type.NUMBER },
                    messStatus: { type: Type.STRING },
                    reason: { type: Type.STRING },
                    groceryItems: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          name: { type: Type.STRING },
                          quantity: { type: Type.STRING },
                          category: { type: Type.STRING },
                        },
                      },
                    },
                    reminderMessage: { type: Type.STRING },
                    notes: { type: Type.STRING },
                  },
                  required: ['actionType', 'label'],
                },
              },
            },
            required: ['actions'],
          },
        },
      }),
      6_500,
      'Action extraction'
    );

    const parsed = JSON.parse(stripJsonCodeFences(res.text || '{}') || '{}') as {
      actions?: Array<Record<string, any>>;
    };
    const rawList = Array.isArray(parsed.actions) ? parsed.actions : [];
    const allowedTypes = new Set([
      'add_expense',
      'add_settlement',
      'mark_attendance',
      'mark_mess',
      'add_grocery',
      'send_reminder',
    ]);

    return rawList
      .filter((item) => item && allowedTypes.has(String(item.actionType || '')))
      .slice(0, 3)
      .map((item, idx): AskSkyProposedActionServer => {
        const actionType = String(item.actionType) as AskSkyProposedActionServer['type'];
        return {
          id: `act_${Date.now().toString(36)}_${idx}`,
          type: actionType,
          label: String(item.label || 'Confirm Action').slice(0, 60),
          title: item.title ? String(item.title).slice(0, 120) : undefined,
          amountRupees:
            typeof item.amountRupees === 'number' && Number.isFinite(item.amountRupees) && item.amountRupees > 0
              ? Math.round(item.amountRupees * 100) / 100
              : undefined,
          category: item.category ? String(item.category) : undefined,
          paidByName: item.paidByName ? String(item.paidByName) : undefined,
          splitMode: item.splitMode === 'custom' ? 'custom' : 'all',
          splitMemberNames: Array.isArray(item.splitMemberNames)
            ? item.splitMemberNames.map((n: unknown) => String(n))
            : undefined,
          fromName: item.fromName ? String(item.fromName) : undefined,
          toName: item.toName ? String(item.toName) : undefined,
          memberName: item.memberName ? String(item.memberName) : undefined,
          date: item.date && /^\d{4}-\d{2}-\d{2}$/.test(String(item.date)) ? String(item.date) : todayIso,
          attendanceStatus: ['P', 'A', 'L', 'WO'].includes(String(item.attendanceStatus || ''))
            ? (String(item.attendanceStatus) as 'P' | 'A' | 'L' | 'WO')
            : undefined,
          workingHours:
            typeof item.workingHours === 'number' && Number.isFinite(item.workingHours)
              ? item.workingHours
              : undefined,
          otHours:
            typeof item.otHours === 'number' && Number.isFinite(item.otHours)
              ? item.otHours
              : undefined,
          messStatus: ['P', 'A', 'FAST'].includes(String(item.messStatus || ''))
            ? (String(item.messStatus) as 'P' | 'A' | 'FAST')
            : undefined,
          reason: item.reason ? String(item.reason).slice(0, 140) : undefined,
          groceryItems: Array.isArray(item.groceryItems)
            ? item.groceryItems
                .filter((g: any) => g && g.name)
                .map((g: any) => ({
                  name: String(g.name).slice(0, 80),
                  quantity: g.quantity ? String(g.quantity).slice(0, 40) : undefined,
                  category: g.category ? String(g.category) : 'Ration',
                }))
            : undefined,
          reminderMessage: item.reminderMessage ? String(item.reminderMessage).slice(0, 400) : undefined,
          notes: item.notes ? String(item.notes).slice(0, 160) : undefined,
        };
      })
      .filter((a) => {
        if (a.type === 'add_expense' || a.type === 'add_settlement') {
          return typeof a.amountRupees === 'number' && a.amountRupees > 0;
        }
        if (a.type === 'add_grocery') {
          return Boolean(a.groceryItems && a.groceryItems.length > 0);
        }
        if (a.type === 'send_reminder') {
          return Boolean(a.reminderMessage);
        }
        return true;
      });
  } catch (err) {
    console.warn('Ask Sky parallel action extraction skipped:', err instanceof Error ? err.message : String(err));
    return [];
  }
}

function extractFriendlyGeminiError(err: unknown): string {
  const rawMsg = err instanceof Error ? err.message : String(err);
  let extractedMsg = rawMsg;
  try {
    const jsonMatch = rawMsg.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      const nested = parsed?.error?.message;
      if (typeof nested === 'string') {
        try {
          const inner = JSON.parse(nested);
          extractedMsg = inner?.error?.message || nested;
        } catch {
          extractedMsg = nested;
        }
      }
    }
  } catch {
    // Keep rawMsg
  }

  if (extractedMsg.includes('free tier is not available') || extractedMsg.includes('billing')) {
    return 'Gemini API free tier is unavailable on this key project. Enable billing or update GEMINI_API_KEY in Settings > Secrets.';
  }
  if (extractedMsg.includes('API_KEY_INVALID') || extractedMsg.includes('API key not valid')) {
    return 'Invalid GEMINI_API_KEY. Please update GEMINI_API_KEY in Settings > Secrets.';
  }
  if (rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED')) {
    return 'Ask Sky is experiencing high traffic right now. Please retry in a few seconds.';
  }
  if (rawMsg.includes('503') || rawMsg.includes('UNAVAILABLE') || rawMsg.toLowerCase().includes('high demand')) {
    return 'Ask Sky is briefly busy right now. Please try again in a moment.';
  }
  if (rawMsg.toLowerCase().includes('timed out') || rawMsg.toLowerCase().includes('timeout') || rawMsg.includes('DEADLINE_EXCEEDED')) {
    return 'Ask Sky took too long to respond. Please check your connection and retry.';
  }
  if (rawMsg.includes('NOT_FOUND') || rawMsg.includes('404')) {
    return 'Ask Sky AI model is temporarily unavailable. Please try again in a moment.';
  }
  return extractedMsg || 'Ask Sky could not generate a response right now.';
}

app.get(
  [
    '/api/ask-sky',
    '/api/gemini/ask-sky',
    '/api/ask-sky-tts',
    '/api/gemini/ask-sky-tts',
    '/api/scan-receipt',
    '/api/gemini/scan-receipt',
  ],
  (_req, res) => {
    res.status(200).json({
      ok: true,
      methodRequired: 'POST',
      aiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
    });
  }
);

async function handleAskSkyStream(req: express.Request, res: express.Response) {
  const rawBodyFlags = req.body as { ttsMode?: boolean } | undefined;
  if (rawBodyFlags?.ttsMode === true) {
    return handleAskSkyTts(req, res);
  }
  const startedAt = Date.now();
  const authHeader = req.headers.authorization || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!idToken) {
    res.status(401).json({
      error: 'Please sign in to use Ask Sky AI.',
      code: 'AUTH_REQUIRED',
    });
    return;
  }

  const accessCheck = await verifyUserAuth(idToken);
  if (accessCheck.ok === false) {
    res.status(accessCheck.status).json({
      error: accessCheck.error,
      code: accessCheck.code,
    });
    return;
  }

  const body = (req.body || {}) as AskSkyRequestBody;
  const hasAudio = Boolean(body.audioData?.data && body.audioData.data.trim().length > 0);
  const hasImage = Boolean(body.imageData?.data && body.imageData.data.trim().length > 0);
  const prompt =
    (body.prompt || '').trim() ||
    (hasImage
      ? 'Analyze this bill/receipt or UPI payment screenshot and extract the amount, title, category, and split summary.'
      : hasAudio
      ? 'Please listen to this voice message and reply clearly in text.'
      : '');

  if (!prompt && !hasAudio && !hasImage) {
    res.status(400).json({ error: 'Please enter a message, send a voice note, or attach a bill photo for Ask Sky.' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    res.status(503).json({
      error: 'Ask Sky AI key is not configured on the server. Set GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const mode: 'fast' | 'deep' = body.mode === 'deep' ? 'deep' : 'fast';
  const wantsStream = body.stream !== false;
  const promptText = buildAskSkyPrompt({ ...body, prompt }, mode);
  const wantsActions = shouldAttemptActionExtraction(prompt, hasAudio, hasImage);
  const cacheKey =
    !hasAudio && !hasImage && !wantsActions && !body.skipCache
      ? sha256Hex(`${accessCheck.uid}|${mode}|${promptText}`)
      : '';

  // Fast cache hit
  if (cacheKey) {
    const cached = aiResponseCache.get(cacheKey);
    if (cached && cached.expMs > Date.now() && cached.fullText) {
      if (!wantsStream) {
        res.status(200).json({
          ok: true,
          fullText: cached.fullText,
          actions: [],
          latencyMs: Date.now() - startedAt,
          mode,
          cached: true,
        });
        return;
      }
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();
      res.write(`data: ${JSON.stringify({ type: 'delta', text: cached.fullText })}\n\n`);
      res.write(
        `data: ${JSON.stringify({
          type: 'done',
          fullText: cached.fullText,
          actions: [],
          latencyMs: Date.now() - startedAt,
          mode,
          cached: true,
        })}\n\n`
      );
      res.end();
      return;
    }
  }

  const ai = getGeminiClient(apiKey);
  const cleanAudioMime = normalizeAudioMimeType(body.audioData?.mimeType);
  const cleanAudioBase64 = body.audioData?.data
    ? body.audioData.data.replace(/^data:[^;]+;base64,/, '').trim()
    : '';
  const cleanImageMime = normalizeImageMimeType(body.imageData?.mimeType);
  const cleanImageBase64 = body.imageData?.data
    ? body.imageData.data.replace(/^data:[^;]+;base64,/, '').trim()
    : '';

  const audioPart =
    hasAudio && cleanAudioBase64
      ? { inlineData: { mimeType: cleanAudioMime, data: cleanAudioBase64 } }
      : undefined;
  const imagePart =
    hasImage && cleanImageBase64
      ? { inlineData: { mimeType: cleanImageMime, data: cleanImageBase64 } }
      : undefined;

  const promptContents =
    audioPart || imagePart
      ? {
          parts: [
            ...(audioPart ? [audioPart] : []),
            ...(imagePart ? [imagePart] : []),
            { text: promptText },
          ],
        }
      : promptText;
  const systemInstruction = buildAskSkySystemInstruction(mode);

  const actionExtractionPromise: Promise<AskSkyProposedActionServer[]> = wantsActions
    ? extractAskSkyActions({ ai, prompt, body, audioPart, imagePart }).catch(() => [])
    : Promise.resolve([]);

  // Valid Gemini models per SDK: gemini-3.5-flash-lite & gemini-4-hydrogen with bounded timeouts
  const attemptModels: Array<{
    model: string;
    level?: ThinkingLevel;
    maxOutputTokens?: number;
    timeoutMs: number;
  }> =
    mode === 'fast'
      ? [
          { model: 'gemini-3.5-flash-lite', level: ThinkingLevel.MINIMAL, maxOutputTokens: 450, timeoutMs: 11_000 },
          { model: 'gemini-3.5-flash-lite', maxOutputTokens: 480, timeoutMs: 13_000 },
          { model: 'gemini-4-hydrogen', level: ThinkingLevel.LOW, timeoutMs: 11_000 },
        ]
      : [
          { model: 'gemini-4-hydrogen', level: ThinkingLevel.MEDIUM, timeoutMs: 5_500 },
          { model: 'gemini-3.5-flash-lite', level: ThinkingLevel.MEDIUM, maxOutputTokens: 1500, timeoutMs: 15_000 },
          { model: 'gemini-3.5-flash-lite', level: ThinkingLevel.LOW, maxOutputTokens: 1500, timeoutMs: 15_000 },
          { model: 'gemini-3.5-flash-lite', maxOutputTokens: 1500, timeoutMs: 15_000 },
        ];

  if (!wantsStream) {
    try {
      let fullText = '';
      for (let idx = 0; idx < attemptModels.length; idx++) {
        const target = attemptModels[idx];
        try {
          const configPayload: Record<string, unknown> = { systemInstruction };
          if (target.level) configPayload.thinkingConfig = { thinkingLevel: target.level };
          if (target.maxOutputTokens) configPayload.maxOutputTokens = target.maxOutputTokens;

          const result = await withTimeout(
            ai.models.generateContent({
              model: target.model,
              contents: promptContents,
              config: configPayload,
            }),
            target.timeoutMs,
            target.model
          );
          fullText = (result.text || '').trim();
          if (fullText) break;
        } catch (retryErr: unknown) {
          const isLastAttempt = idx === attemptModels.length - 1;
          if (isLastAttempt || !isRetryableGeminiError(retryErr)) throw retryErr;
          await new Promise((r) => setTimeout(r, 100));
        }
      }

      if (!fullText) {
        res.status(502).json({ error: 'Ask Sky returned an empty response. Please try again.' });
        return;
      }

      const actions = await withTimeout(actionExtractionPromise, 4_500, 'Action wait').catch(() => []);

      if (cacheKey) {
        aiResponseCache.set(cacheKey, { fullText, expMs: Date.now() + 45_000 });
        if (aiResponseCache.size > 400) aiResponseCache.clear();
      }

      res.status(200).json({
        ok: true,
        fullText,
        actions,
        latencyMs: Date.now() - startedAt,
        mode,
      });
      return;
    } catch (err: unknown) {
      console.error('Ask Sky Gemini API Error (JSON):', err);
      res.status(500).json({ error: extractFriendlyGeminiError(err) });
      return;
    }
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let closed = false;
  const keepalive = setInterval(() => {
    if (!closed && !res.writableEnded) {
      res.write(': keepalive\n\n');
    }
  }, 7_000);

  res.on('close', () => {
    clearInterval(keepalive);
    if (!res.writableEnded) {
      closed = true;
    }
  });

  const sendEvent = (payload: Record<string, unknown>) => {
    if (closed || res.writableEnded) return;
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  // Flush initial status chunk immediately so mobile proxies & WebViews open the stream with zero delay
  res.write(': sky-ready\n\n');
  sendEvent({ type: 'status', stage: 'thinking', mode });

  try {
    let fullText = '';

    for (let idx = 0; idx < attemptModels.length; idx++) {
      const target = attemptModels[idx];
      let iterator: AsyncIterator<{ text?: string }> | null = null;
      try {
        const configPayload: Record<string, unknown> = { systemInstruction };
        if (target.level) {
          configPayload.thinkingConfig = { thinkingLevel: target.level };
        }
        if (target.maxOutputTokens) {
          configPayload.maxOutputTokens = target.maxOutputTokens;
        }

        const stream = await withTimeout(
          ai.models.generateContentStream({
            model: target.model,
            contents: promptContents,
            config: configPayload,
          }),
          target.timeoutMs,
          target.model
        );

        iterator = stream[Symbol.asyncIterator]();
        while (!closed) {
          const nextItem = await withTimeout(
            iterator.next(),
            fullText.length === 0 ? target.timeoutMs : 20_000,
            fullText.length === 0 ? `${target.model} first chunk` : `${target.model} stream chunk`
          );
          if (nextItem.done) break;
          const chunkText = nextItem.value?.text || '';
          if (chunkText) {
            fullText += chunkText;
            sendEvent({ type: 'delta', text: chunkText });
          }
        }
        if (fullText.trim() || closed) {
          break;
        }
      } catch (retryErr: unknown) {
        if (iterator?.return) {
          iterator.return().catch(() => {});
        }
        const isLastAttempt = idx === attemptModels.length - 1;
        const canRetryFallback =
          !closed && fullText.length === 0 && !isLastAttempt && isRetryableGeminiError(retryErr);
        if (!canRetryFallback) {
          throw retryErr;
        }
        await new Promise((r) => setTimeout(r, 100));
      }
    }

    const trimmedOut = fullText.trim();
    if (!trimmedOut && !closed) {
      sendEvent({ type: 'error', message: 'Ask Sky could not produce an answer. Please try again.' });
      res.end();
      return;
    }

    const actions = !closed
      ? await withTimeout(actionExtractionPromise, 4_500, 'Action wait').catch(() => [])
      : [];
    if (!closed && actions.length > 0) {
      sendEvent({ type: 'actions', actions });
    }

    if (cacheKey && trimmedOut && !closed) {
      aiResponseCache.set(cacheKey, {
        fullText: trimmedOut,
        expMs: Date.now() + 45_000,
      });
      if (aiResponseCache.size > 400) aiResponseCache.clear();
    }

    if (!closed) {
      const latencyMs = Date.now() - startedAt;
      sendEvent({
        type: 'done',
        fullText: trimmedOut,
        actions,
        latencyMs,
        mode,
      });
      res.end();
    }
  } catch (err: unknown) {
    console.error('Ask Sky Gemini API Error:', err instanceof Error ? err.message : String(err));
    sendEvent({ type: 'error', message: extractFriendlyGeminiError(err) });
    if (!res.writableEnded) {
      res.end();
    }
  } finally {
    clearInterval(keepalive);
  }
}

app.post(['/api/ask-sky', '/api/gemini/ask-sky'], handleAskSkyStream);

// AI Bill & UPI Receipt Scanner (Snap-to-Split)
async function handleScanReceipt(req: express.Request, res: express.Response) {
  const startedAt = Date.now();
  const authHeader = req.headers.authorization || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!idToken) {
    res.status(401).json({
      error: 'Please sign in to scan bills and UPI screenshots.',
      code: 'AUTH_REQUIRED',
    });
    return;
  }

  const accessCheck = await verifyUserAuth(idToken);
  if (accessCheck.ok === false) {
    res.status(accessCheck.status).json({
      error: accessCheck.error,
      code: accessCheck.code,
    });
    return;
  }

  const body = (req.body || {}) as {
    imageBase64?: string;
    mimeType?: string;
    todayDate?: string;
  };
  const cleanBase64 = (body.imageBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
  if (!cleanBase64) {
    res.status(400).json({ error: 'Please attach a clear bill or UPI payment screenshot.' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    res.status(503).json({
      error: 'AI Receipt Scanner is unavailable until GEMINI_API_KEY is configured on the server.',
    });
    return;
  }

  const ai = getGeminiClient(apiKey);
  const mimeType = normalizeImageMimeType(body.mimeType);
  const fallbackDate = body.todayDate || new Date().toISOString().slice(0, 10);

  const scanPrompt = [
    'Extract structured Indian roommate expense fields from this bill receipt, kirana slip, electricity/gas bill, or GPay/PhonePe/Paytm UPI payment screenshot.',
    `If date is missing or unclear, leave date as empty string "" (client defaults to ${fallbackDate}).`,
    'Category MUST strictly be one of: Gas, Milk, Electricity, Water, Food, Rent, Internet, Groceries, Other.',
    'Keep title crisp and clean (e.g., "Blinkit Groceries", "Electricity Bill", "Kirana Ration", "Milk Dairy").',
    'Include UPI reference / UTR or brief itemized summary in itemsSummary (max 120 chars).',
  ].join('\n');

  const scannerModels: Array<{ model: string; level: ThinkingLevel }> = [
    { model: 'gemini-3.5-flash-lite', level: ThinkingLevel.MINIMAL },
    { model: 'gemini-4-hydrogen', level: ThinkingLevel.LOW },
  ];

  let lastErr: unknown = null;
  for (let idx = 0; idx < scannerModels.length; idx++) {
    const target = scannerModels[idx];
    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model: target.model,
          contents: {
            parts: [
              { inlineData: { mimeType, data: cleanBase64 } },
              { text: scanPrompt },
            ],
          },
          config: {
            thinkingConfig: { thinkingLevel: target.level },
            maxOutputTokens: 420,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING, description: 'Short descriptive expense title' },
                amountRupees: { type: Type.NUMBER, description: 'Total INR amount paid' },
                category: {
                  type: Type.STRING,
                  description:
                    'One of: Gas, Milk, Electricity, Water, Food, Rent, Internet, Groceries, Other',
                },
                date: { type: Type.STRING, description: 'YYYY-MM-DD or empty string' },
                merchant: { type: Type.STRING, description: 'Store, vendor, or UPI payee name' },
                upiRef: { type: Type.STRING, description: 'UPI UTR/Reference ID if visible' },
                itemsSummary: { type: Type.STRING, description: 'Short summary of items or remark' },
                confidence: { type: Type.STRING, description: 'high, medium, or low' },
              },
              required: ['title', 'amountRupees', 'category'],
            },
          },
        }),
        15_000,
        target.model
      );

      const parsed = JSON.parse(stripJsonCodeFences(response.text || '{}') || '{}') as Record<string, unknown>;
      const allowedCategories = new Set([
        'Gas',
        'Milk',
        'Electricity',
        'Water',
        'Food',
        'Rent',
        'Internet',
        'Groceries',
        'Other',
      ]);
      const rawCat = String(parsed.category || 'Other');
      const category = allowedCategories.has(rawCat) ? rawCat : 'Other';
      const rawAmt = Number(parsed.amountRupees || 0);
      const amountRupees = Number.isFinite(rawAmt) && rawAmt > 0 ? Math.round(rawAmt * 100) / 100 : 0;
      const rawDate = String(parsed.date || '').trim();
      const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : fallbackDate;

      res.status(200).json({
        ok: true,
        receipt: {
          title: String(parsed.title || parsed.merchant || 'Scanned Receipt').slice(0, 100),
          amountRupees,
          category,
          date,
          merchant: String(parsed.merchant || '').slice(0, 80),
          upiRef: String(parsed.upiRef || '').slice(0, 60),
          itemsSummary: String(parsed.itemsSummary || '').slice(0, 140),
          confidence: String(parsed.confidence || (amountRupees > 0 ? 'high' : 'low')),
        },
        latencyMs: Date.now() - startedAt,
      });
      return;
    } catch (err: unknown) {
      lastErr = err;
      if (idx === scannerModels.length - 1 || !isRetryableGeminiError(err)) {
        break;
      }
    }
  }

  console.error('Receipt Scanner API Error:', lastErr instanceof Error ? lastErr.message : String(lastErr));
  res.status(500).json({ error: extractFriendlyGeminiError(lastErr) });
}

app.post(['/api/scan-receipt', '/api/gemini/scan-receipt'], handleScanReceipt);

function sanitizeSpeechTextForTts(raw: string): string {
  const plain = raw
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^[-*•]\s+/gm, '')
    .replace(/₹\s*([0-9,]+(?:\.[0-9]+)?)/g, '$1 rupees')
    .replace(/\s+/g, ' ')
    .trim();

  if (plain.length <= 460) return plain;
  const sliced = plain.slice(0, 457);
  const lastBreak = Math.max(sliced.lastIndexOf('. '), sliced.lastIndexOf('। '), sliced.lastIndexOf(' '));
  return (lastBreak > 240 ? sliced.slice(0, lastBreak) : sliced).trim() + '.';
}

// Spoken AI Voice Note Synthesizer (Gemini TTS via v1beta, free for all signed-in roommates)
async function handleAskSkyTts(req: express.Request, res: express.Response) {
  const startedAt = Date.now();
  const authHeader = req.headers.authorization || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!idToken) {
    res.status(401).json({
      error: 'Please sign in to generate Ask Sky voice replies.',
      code: 'AUTH_REQUIRED',
    });
    return;
  }

  const accessCheck = await verifyUserAuth(idToken);
  if (accessCheck.ok === false) {
    res.status(accessCheck.status).json({
      error: accessCheck.error,
      code: accessCheck.code,
    });
    return;
  }

  const body = (req.body || {}) as { text?: string; voiceName?: string };
  const speechText = sanitizeSpeechTextForTts(String(body.text || ''));
  if (!speechText) {
    res.status(400).json({ error: 'Please provide text for Ask Sky to speak.' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    res.status(503).json({
      error: 'Ask Sky AI key is not configured on the server. Set GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const allowedVoices = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);
  const voiceName = allowedVoices.has(String(body.voiceName || ''))
    ? String(body.voiceName)
    : 'Kore';

  try {
    const aiBeta = getGeminiBetaClient(apiKey);
    let audioBase64: string | undefined;
    let mimeType = 'audio/wav';

    try {
      const interaction = (await withTimeout(
        (aiBeta as any).interactions.create({
          model: 'gemini-3.8-flash-lite-tts',
          input: speechText,
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: {
              voice: voiceName,
              style: 'Warm, clear, friendly roommate assistant',
            },
          },
          store: false,
        }),
        18_000,
        'TTS'
      )) as { output_audio?: { data?: string; mime_type?: string } };
      if (interaction?.output_audio?.data) {
        audioBase64 = interaction.output_audio.data;
        mimeType = interaction.output_audio.mime_type || 'audio/wav';
      }
    } catch (interErr: unknown) {
      console.warn(
        'Ask Sky TTS interactions fallback:',
        interErr instanceof Error ? interErr.message : String(interErr)
      );
    }

    if (!audioBase64) {
      const ttsResponse = await withTimeout(
        aiBeta.models.generateContent({
          model: 'gemini-3.8-flash-lite-tts',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: speechText,
                  speechMetadata: {
                    style: 'Warm, clear, friendly roommate assistant',
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName,
                },
              },
            },
          },
        }),
        18_000,
        'TTS fallback'
      );

      const parts = ttsResponse.candidates?.[0]?.content?.parts || [];
      const audioPart = parts.find((p) => Boolean(p.inlineData?.data));
      audioBase64 = audioPart?.inlineData?.data;
      mimeType = audioPart?.inlineData?.mimeType || 'audio/wav';
    }

    if (!audioBase64) {
      res.status(502).json({
        error: 'Ask Sky Voice synthesizer returned empty audio. Please try again.',
      });
      return;
    }

    res.status(200).json({
      ok: true,
      mimeType,
      audioBase64,
      spokenText: speechText,
      latencyMs: Date.now() - startedAt,
    });
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    console.error('Ask Sky TTS Error:', rawMsg);
    const status = rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED') ? 429 : 500;
    res.status(status).json({
      error:
        status === 429
          ? 'Ask Sky Voice is busy right now. Please try again in a few seconds.'
          : 'Could not generate AI voice message right now.',
    });
  }
}

app.post(['/api/ask-sky-tts', '/api/gemini/ask-sky-tts'], handleAskSkyTts);

// Extract durable long-term memories from Ask Sky text/voice conversations
app.post(['/api/sky-memory/extract', '/api/gemini/sky-memory/extract'], async (req, res) => {
  const authHeader = req.headers.authorization || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const accessCheck = await verifyUserAuth(idToken);
  if (accessCheck.ok === false) {
    res.status(accessCheck.status).json({ error: accessCheck.error });
    return;
  }

  const body = (req.body || {}) as {
    transcript?: string;
    mode?: 'room' | 'friend';
    existingFacts?: string[];
  };
  const transcript = String(body.transcript || '').trim().slice(0, 6000);
  if (transcript.length < 18) {
    res.status(200).json({ ok: true, memories: [] });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    res.status(200).json({ ok: true, memories: [] });
    return;
  }

  const existingList = Array.isArray(body.existingFacts)
    ? body.existingFacts.slice(0, 25).map((f) => String(f).slice(0, 200))
    : [];

  try {
    const ai = getGeminiClient(apiKey);
    const prompt = [
      'Extract up to 3 durable, genuinely useful long-term facts about the user from this conversation so their AI friend "Sky" remembers them in future calls/chats.',
      'Focus ONLY on meaningful personal preferences, relationship context, work/study routine, life goals, room habits, or emotional milestones.',
      'Do NOT store trivial greetings, one-off arithmetic, or facts already listed in [ALREADY_KNOWN].',
      'Write each fact concisely in 3rd or 2nd person (max 180 chars), e.g., "Works night shifts and prefers dinner after 10 PM" or "Stressed about upcoming college exams; best friend Rohan helps keep them motivated".',
      existingList.length ? `[ALREADY_KNOWN]\n- ${existingList.join('\n- ')}` : '',
      `[CONVERSATION (${body.mode === 'friend' ? 'Close Friend' : 'Room'} Mode)]\n${transcript}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const response = await withTimeout(
      ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          maxOutputTokens: 320,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              memories: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    category: {
                      type: Type.STRING,
                      description: 'One of: personal, relationship, preference, room, goal, other',
                    },
                    fact: { type: Type.STRING },
                    importance: {
                      type: Type.STRING,
                      description: 'high or normal',
                    },
                  },
                  required: ['category', 'fact', 'importance'],
                },
              },
            },
            required: ['memories'],
          },
        },
      }),
      10_000,
      'Memory extract'
    );

    const parsed = JSON.parse(stripJsonCodeFences(response.text || '{}') || '{}') as {
      memories?: Array<{ category?: string; fact?: string; importance?: string }>;
    };
    const allowedCats = new Set(['personal', 'relationship', 'preference', 'room', 'goal', 'other']);
    const cleaned = (Array.isArray(parsed.memories) ? parsed.memories : [])
      .map((m) => ({
        category: allowedCats.has(String(m.category || '')) ? String(m.category) : 'personal',
        fact: String(m.fact || '').trim().slice(0, 320),
        importance: m.importance === 'high' ? 'high' : 'normal',
      }))
      .filter((m) => m.fact.length >= 8)
      .slice(0, 3);

    res.status(200).json({ ok: true, memories: cleaned });
  } catch (err) {
    console.warn('Sky memory extract skipped:', err instanceof Error ? err.message : String(err));
    res.status(200).json({ ok: true, memories: [] });
  }
});

function decodeMusicHtmlEntities(raw: unknown): string {
  return String(raw || '')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .trim();
}

// Search full-length Hindi, Punjabi, Lo-Fi & Global songs with instant streaming + multi-provider fallback
app.get('/api/music/search', async (req, res) => {
  const authHeader = req.headers.authorization || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken) {
    res.status(401).json({ error: 'Please sign in to search music.' });
    return;
  }
  const accessCheck = await verifyUserAuth(idToken);
  if (accessCheck.ok === false) {
    res.status(accessCheck.status).json({ error: accessCheck.error });
    return;
  }

  const rawQ = String(req.query.q || 'hindi trending').trim().slice(0, 80) || 'hindi trending';
  const rawCountry = String(req.query.country || 'IN').toUpperCase();
  const country = /^[A-Z]{2}$/.test(rawCountry) ? rawCountry : 'IN';
  const limit = Math.min(25, Math.max(5, Number(req.query.limit) || 18));

  // 1. Primary: Full-length Indian & Global catalog (160/320kbps AAC with range streaming)
  const saavnMirrors = [
    `https://jiosaavn-api-privatecvc2.vercel.app/search/songs?query=${encodeURIComponent(rawQ)}&limit=${limit}`,
    `https://saavn.sumit.co/api/search/songs?query=${encodeURIComponent(rawQ)}&limit=${limit}`,
  ];
  const getMediaHref = (entry?: { link?: string; url?: string }) =>
    String(entry?.link || entry?.url || '').trim();

  for (const mirrorUrl of saavnMirrors) {
    try {
      const saavnRes = await fetch(mirrorUrl, {
        signal: AbortSignal.timeout(6500),
        headers: { 'User-Agent': 'RoomKhata/3.4.0', Accept: 'application/json' },
      });
      const ct = (saavnRes.headers.get('content-type') || '').toLowerCase();
      if (!saavnRes.ok || ct.includes('text/html')) continue;
      const saavnJson = (await saavnRes.json()) as {
        data?: { results?: Array<Record<string, any>> };
      };
      const results = Array.isArray(saavnJson.data?.results) ? saavnJson.data.results : [];
      const tracks = results
        .map((item) => {
          const downloads: Array<{ quality?: string; link?: string; url?: string }> = Array.isArray(
            item.downloadUrl
          )
            ? item.downloadUrl
            : [];
          const pickStream =
            getMediaHref(downloads.find((d) => d.quality === '160kbps')) ||
            getMediaHref(downloads.find((d) => d.quality === '320kbps')) ||
            getMediaHref(downloads.find((d) => d.quality === '96kbps')) ||
            getMediaHref(downloads[downloads.length - 1]);
          if (!pickStream || !pickStream.startsWith('https://')) return null;

          const images: Array<{ quality?: string; link?: string; url?: string }> = Array.isArray(
            item.image
          )
            ? item.image
            : [];
          const artworkUrl =
            getMediaHref(images.find((img) => img.quality === '500x500')) ||
            getMediaHref(images[images.length - 1]);

          let primaryArtists = '';
          if (Array.isArray(item.artists?.primary)) {
            primaryArtists = item.artists.primary
              .map((a: { name?: string }) => decodeMusicHtmlEntities(a?.name))
              .filter(Boolean)
              .join(', ');
          } else if (typeof item.primaryArtists === 'string') {
            primaryArtists = decodeMusicHtmlEntities(item.primaryArtists);
          } else if (Array.isArray(item.primaryArtists)) {
            primaryArtists = item.primaryArtists
              .map((a: { name?: string }) => decodeMusicHtmlEntities(a?.name))
              .filter(Boolean)
              .join(', ');
          }

          return {
            id: `saavn_${item.id || Math.random().toString(36).slice(2)}`,
            title: decodeMusicHtmlEntities(item.name || 'Untitled Track').slice(0, 140),
            artist: (primaryArtists || 'Unknown Artist').slice(0, 110),
            album: decodeMusicHtmlEntities(item.album?.name || '').slice(0, 100),
            artworkUrl: artworkUrl.startsWith('https://') ? artworkUrl : '',
            previewUrl: pickStream,
            durationSec: Math.max(30, Math.round(Number(item.duration || 210))),
            source: 'saavn' as const,
          };
        })
        .filter((t): t is NonNullable<typeof t> => Boolean(t));

      if (tracks.length > 0) {
        res.status(200).json({ ok: true, query: rawQ, tracks, fullLength: true });
        return;
      }
    } catch (err) {
      console.warn('Primary music upstream error:', err instanceof Error ? err.message : String(err));
    }
  }

  // 2. Secondary: Audius Full-Length Stream Catalog
  try {
    const audiusRes = await fetch(
      `https://discoveryprovider.audius.co/v1/tracks/search?query=${encodeURIComponent(
        rawQ
      )}&app_name=RoomKhata`,
      { signal: AbortSignal.timeout(6500) }
    );
    if (audiusRes.ok) {
      const audiusJson = (await audiusRes.json()) as { data?: Array<Record<string, any>> };
      const tracks = (Array.isArray(audiusJson.data) ? audiusJson.data : [])
        .slice(0, limit)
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
          source: 'audius' as const,
        }));

      if (tracks.length > 0) {
        res.status(200).json({ ok: true, query: rawQ, tracks, fullLength: true });
        return;
      }
    }
  } catch (err) {
    console.warn('Audius fallback upstream error:', err instanceof Error ? err.message : String(err));
  }

  // 3. Final fallback: iTunes Search API
  try {
    const upstream = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(rawQ)}&media=music&entity=song&country=${country}&limit=${limit}`,
      { signal: AbortSignal.timeout(6500) }
    );
    if (!upstream.ok) {
      res.status(200).json({ ok: true, query: rawQ, tracks: [], fallback: true });
      return;
    }
    const data = (await upstream.json()) as { results?: Array<Record<string, any>> };
    const tracks = (Array.isArray(data.results) ? data.results : [])
      .filter((item) => typeof item.previewUrl === 'string' && item.previewUrl.startsWith('https://'))
      .map((item) => {
        const artRaw = String(item.artworkUrl100 || '');
        const artworkUrl = artRaw ? artRaw.replace('100x100bb', '600x600bb') : '';
        return {
          id: `itunes_${item.trackId || Math.random().toString(36).slice(2)}`,
          title: String(item.trackName || 'Untitled Track').slice(0, 140),
          artist: String(item.artistName || 'Unknown Artist').slice(0, 100),
          album: String(item.collectionName || '').slice(0, 100),
          artworkUrl,
          previewUrl: String(item.previewUrl),
          durationSec: 30,
          source: 'itunes' as const,
        };
      });

    res.status(200).json({ ok: true, query: rawQ, tracks, fullLength: false });
  } catch (err) {
    console.warn('Music search upstream error:', err instanceof Error ? err.message : String(err));
    res.status(200).json({ ok: true, query: rawQ, tracks: [], fallback: true });
  }
});

// Strict SSRF-safe Spotify link/URI/share-text resolver (returns public metadata & up to 100 tracks)
type ServerSpotifyKind = 'track' | 'playlist' | 'album' | 'episode';
const SPOTIFY_ALLOWED_HOSTS = new Set([
  'open.spotify.com',
  'play.spotify.com',
  'spotify.link',
  'spoti.fi',
]);
const SPOTIFY_WEB_HOSTS = new Set(['open.spotify.com', 'play.spotify.com']);
const SPOTIFY_SHORT_HOSTS = new Set(['spotify.link', 'spoti.fi']);
const SPOTIFY_KINDS = new Set<ServerSpotifyKind>(['track', 'playlist', 'album', 'episode']);
const SPOTIFY_ID_RE = /^[A-Za-z0-9]{10,40}$/;

function normalizeSpotifyText(raw: unknown): string {
  return String(raw || '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseServerSpotifyUrl(
  rawUrl: string
): { kind?: ServerSpotifyKind; id?: string; shortUrl?: string } | null {
  let u: URL;
  try {
    u = new URL(rawUrl);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase();
  if (
    (u.protocol !== 'https:' && u.protocol !== 'http:') ||
    u.username ||
    u.password ||
    u.port ||
    !SPOTIFY_ALLOWED_HOSTS.has(host)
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
    const kind = parts[0].toLowerCase() as ServerSpotifyKind;
    const id = parts[1];
    if (SPOTIFY_KINDS.has(kind) && SPOTIFY_ID_RE.test(id)) {
      return { kind, id };
    }
  }
  return null;
}

function extractServerSpotifyInput(
  raw: string,
  maxLen = 1000
): { kind?: ServerSpotifyKind; id?: string; shortUrl?: string } | null {
  const input = String(raw || '').trim();
  if (!input || input.length > maxLen) return null;

  const tokens = input.split(/[\s"'<>()[\]]+/).filter(Boolean);
  for (const rawTok of tokens) {
    const tok = rawTok.replace(/^[.,!?;:]+|[.,!?;:]+$/g, '');
    if (!tok) continue;

    if (/^spotify:/i.test(tok)) {
      const m = tok.match(/^spotify:(?:user:[^:\s]+:)?(track|playlist|album|episode):([A-Za-z0-9]{10,40})$/i);
      if (m) {
        const kind = m[1].toLowerCase() as ServerSpotifyKind;
        const id = m[2];
        if (SPOTIFY_KINDS.has(kind) && SPOTIFY_ID_RE.test(id)) {
          return { kind, id };
        }
      }
      continue;
    }

    if (tok.includes('://')) {
      const parsed = parseServerSpotifyUrl(tok);
      if (parsed) return parsed;
      continue;
    }

    if (/^(?:open\.spotify\.com|play\.spotify\.com|spotify\.link|spoti\.fi)\//i.test(tok)) {
      const parsed = parseServerSpotifyUrl(`https://${tok}`);
      if (parsed) return parsed;
    }
  }
  return null;
}

async function readResponseTextCapped(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      const remaining = maxBytes - total;
      if (remaining <= 0) {
        await reader.cancel().catch(() => {});
        break;
      }
      if (value.byteLength > remaining) {
        chunks.push(value.subarray(0, remaining));
        total += remaining;
        await reader.cancel().catch(() => {});
        break;
      }
      chunks.push(value);
      total += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(merged);
}

app.get('/api/music/spotify', async (req, res) => {
  const authHeader = req.headers.authorization || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken) {
    res.status(401).json({ ok: false, error: 'Please sign in to load Spotify links.' });
    return;
  }
  const accessCheck = await verifyUserAuth(idToken);
  if (accessCheck.ok === false) {
    res.status(accessCheck.status).json({ ok: false, error: accessCheck.error });
    return;
  }

  const rawInput = String(req.query.url || '').trim().slice(0, 1000);
  const extracted = extractServerSpotifyInput(rawInput, 1000);
  if (!extracted) {
    res.status(400).json({ ok: false, error: 'Please paste a valid Spotify playlist, album, or track link.' });
    return;
  }

  let kind = extracted.kind;
  let id = extracted.id;

  // Resolve allowlisted short links (spotify.link / spoti.fi) with strict per-hop validation
  if ((!kind || !id) && extracted.shortUrl) {
    let currentUrl = extracted.shortUrl;
    for (let hop = 0; hop < 5; hop++) {
      let parsedCur: URL;
      try {
        parsedCur = new URL(currentUrl);
      } catch {
        break;
      }
      const curHost = parsedCur.hostname.toLowerCase();
      if (
        parsedCur.protocol !== 'https:' ||
        parsedCur.username ||
        parsedCur.password ||
        parsedCur.port ||
        !SPOTIFY_ALLOWED_HOSTS.has(curHost)
      ) {
        res.status(400).json({ ok: false, error: 'Please paste a valid Spotify playlist, album, or track link.' });
        return;
      }

      const direct = parseServerSpotifyUrl(currentUrl);
      if (direct?.kind && direct?.id) {
        kind = direct.kind;
        id = direct.id;
        break;
      }

      try {
        const hopRes = await fetch(currentUrl, {
          method: 'GET',
          redirect: 'manual',
          signal: AbortSignal.timeout(6000),
          headers: { 'User-Agent': 'Mozilla/5.0' },
        });
        const location = hopRes.headers.get('location');
        if (hopRes.status >= 300 && hopRes.status < 400 && location) {
          let nextUrl: URL;
          try {
            nextUrl = new URL(location, parsedCur);
          } catch {
            break;
          }
          const nextHost = nextUrl.hostname.toLowerCase();
          if (
            nextUrl.protocol !== 'https:' ||
            nextUrl.username ||
            nextUrl.password ||
            nextUrl.port ||
            !SPOTIFY_ALLOWED_HOSTS.has(nextHost)
          ) {
            break;
          }
          currentUrl = nextUrl.toString();
          continue;
        }
        if (hopRes.ok) {
          const shortBody = await readResponseTextCapped(hopRes, 200 * 1024);
          const fromBody = extractServerSpotifyInput(shortBody, 200 * 1024);
          if (fromBody?.kind && fromBody?.id) {
            kind = fromBody.kind;
            id = fromBody.id;
          }
        }
        break;
      } catch {
        break;
      }
    }
  }

  if (!kind || !id || !SPOTIFY_KINDS.has(kind) || !SPOTIFY_ID_RE.test(id)) {
    res.status(400).json({ ok: false, error: 'Please paste a valid Spotify playlist, album, or track link.' });
    return;
  }

  const canonicalUrl = `https://open.spotify.com/${kind}/${id}`;
  const embedUrl = `https://open.spotify.com/embed/${kind}/${id}?utm_source=generator&theme=0`;
  const fixedFetchUrl = `https://open.spotify.com/embed/${kind}/${id}`;

  const pickHttps = (vals: unknown[]): string => {
    for (const v of vals) {
      if (typeof v === 'string' && v.startsWith('https://')) return v;
    }
    return '';
  };

  try {
    const embedRes = await fetch(fixedFetchUrl, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
      headers: {
        'User-Agent': 'Mozilla/5.0',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    if (embedRes.ok) {
      const html = await readResponseTextCapped(embedRes, 1.5 * 1024 * 1024);
      const match = html.match(/<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i);
      if (match && match[1]) {
        const parsed = JSON.parse(match[1]) as {
          props?: { pageProps?: { state?: { data?: { entity?: Record<string, any> } } } };
        };
        const entity = parsed?.props?.pageProps?.state?.data?.entity;
        if (entity && typeof entity === 'object') {
          const title = normalizeSpotifyText(entity.name || entity.title || 'Spotify').slice(0, 160);
          const entityArtists = Array.isArray(entity.artists)
            ? entity.artists
                .map((a: { name?: string }) => normalizeSpotifyText(a?.name))
                .filter(Boolean)
                .join(', ')
            : '';
          const subtitle = normalizeSpotifyText(
            entity.subtitle || entityArtists || entity.show?.name || entity.description || ''
          ).slice(0, 180);
          const artworkUrl = pickHttps([
            entity.coverArt?.sources?.[0]?.url,
            entity.visualIdentity?.image?.[0]?.url,
            entity.images?.[0]?.url,
            entity.image?.url,
          ]);

          const tracks: Array<{
            id: string;
            spotifyUri: string;
            title: string;
            artist: string;
            durationSec: number;
            previewUrl?: string;
            artworkUrl?: string;
          }> = [];

          if (Array.isArray(entity.trackList) && entity.trackList.length > 0) {
            for (let i = 0; i < Math.min(entity.trackList.length, 100); i++) {
              const item = entity.trackList[i] as Record<string, any>;
              const tTitle = normalizeSpotifyText(item.title || item.name);
              if (!tTitle) continue;
              const spotifyUri = typeof item.uri === 'string' ? item.uri : '';
              const uriTail = spotifyUri.split(':').pop() || '';
              const itemId = SPOTIFY_ID_RE.test(uriTail) ? uriTail : `${id}_${i}`;
              const tArtist = normalizeSpotifyText(
                item.subtitle ||
                  (Array.isArray(item.artists)
                    ? item.artists
                        .map((a: { name?: string }) => normalizeSpotifyText(a?.name))
                        .filter(Boolean)
                        .join(', ')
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
                typeof item.audioPreview?.url === 'string' &&
                item.audioPreview.url.startsWith('https://')
                  ? item.audioPreview.url
                  : undefined;
              const trackArt = pickHttps([
                item.coverArt?.sources?.[0]?.url,
                item.image?.url,
                artworkUrl,
              ]);
              tracks.push({
                id: itemId,
                spotifyUri: spotifyUri || `spotify:track:${itemId}`,
                title: tTitle.slice(0, 140),
                artist: (tArtist || 'Artist').slice(0, 120),
                durationSec,
                ...(previewUrl ? { previewUrl } : {}),
                ...(trackArt ? { artworkUrl: trackArt } : {}),
              });
            }
          } else if ((kind === 'track' || kind === 'episode') && title) {
            const rawDur = Number(entity.duration || entity.duration_ms || 0);
            const durationSec =
              rawDur > 1500
                ? Math.max(15, Math.round(rawDur / 1000))
                : rawDur > 0
                ? Math.max(15, Math.round(rawDur))
                : 210;
            const previewUrl =
              typeof entity.audioPreview?.url === 'string' &&
              entity.audioPreview.url.startsWith('https://')
                ? entity.audioPreview.url
                : undefined;
            tracks.push({
              id,
              spotifyUri: `spotify:${kind}:${id}`,
              title: title.slice(0, 140),
              artist: (subtitle || 'Artist').slice(0, 120),
              durationSec,
              ...(previewUrl ? { previewUrl } : {}),
              ...(artworkUrl ? { artworkUrl } : {}),
            });
          }

          res.status(200).json({
            ok: true,
            kind,
            id,
            title,
            subtitle,
            artworkUrl,
            embedUrl,
            canonicalUrl,
            tracks,
            note:
              kind === 'playlist' && tracks.length >= 100
                ? 'Showing the first 100 public playlist tracks.'
                : tracks.length === 0 && kind === 'playlist'
                ? 'No public tracks were returned for this playlist. If it is private, set it to Public in Spotify.'
                : undefined,
          });
          return;
        }
      }
    }
  } catch (err) {
    console.warn('Spotify embed fetch error:', err instanceof Error ? err.message : String(err));
  }

  // Fallback: Spotify public oEmbed metadata
  try {
    const oembedRes = await fetch(
      `https://open.spotify.com/oembed?url=${encodeURIComponent(canonicalUrl)}`,
      { signal: AbortSignal.timeout(5000), headers: { 'User-Agent': 'Mozilla/5.0' } }
    );
    if (oembedRes.ok) {
      const odata = (await oembedRes.json()) as { title?: string; thumbnail_url?: string };
      res.status(200).json({
        ok: true,
        kind,
        id,
        title: normalizeSpotifyText(odata.title || 'Spotify').slice(0, 160),
        subtitle:
          kind === 'playlist' ? 'Spotify Playlist' : kind === 'album' ? 'Spotify Album' : 'Spotify Track',
        artworkUrl:
          typeof odata.thumbnail_url === 'string' && odata.thumbnail_url.startsWith('https://')
            ? odata.thumbnail_url
            : '',
        embedUrl,
        canonicalUrl,
        tracks: [],
        note: 'Track list could not be imported for this link. If it is private, switch it to Public in Spotify or use the embedded player below.',
      });
      return;
    }
  } catch {
    // fall through to generic embed response
  }

  res.status(200).json({
    ok: true,
    kind,
    id,
    title: kind === 'playlist' ? 'Spotify Playlist' : kind === 'album' ? 'Spotify Album' : 'Spotify Track',
    subtitle: 'Spotify Player',
    artworkUrl: '',
    embedUrl,
    canonicalUrl,
    tracks: [],
    note: 'Loaded Spotify player. If track list import is unavailable, tap Play inside the Spotify card below.',
  });
});

async function startServer() {
  // Dedicated Android APK download endpoints (before Vite SPA fallback & static cache)
  app.get(
    [
      '/downloads/RoomKhata-v3.4.0.apk',
      '/downloads/RoomKhata-v3.3.1.apk',
      '/downloads/RoomKhata-v3.3.0.apk',
      '/downloads/RoomKhata-v3.2.2.apk',
      '/downloads/RoomKhata-v3.2.1.apk',
      '/downloads/RoomKhata-v3.2.0.apk',
      '/downloads/RoomKhata-v3.1.2.apk',
      '/downloads/RoomKhata-v3.1.1.apk',
      '/downloads/RoomKhata-v3.1.apk',
      '/downloads/RoomKhata-v3.0.apk',
      '/RoomKhata-latest.apk',
    ],
    (_req, res) => {
      const candidates = [
        path.join(__dirname, 'public', 'downloads', 'RoomKhata-v3.4.0.apk'),
        path.join(distPath, 'downloads', 'RoomKhata-v3.4.0.apk'),
        path.join(__dirname, 'public', 'downloads', 'RoomKhata-v3.3.1.apk'),
        path.join(distPath, 'downloads', 'RoomKhata-v3.3.1.apk'),
        path.join(__dirname, 'public', 'downloads', 'RoomKhata-v3.3.0.apk'),
        path.join(distPath, 'downloads', 'RoomKhata-v3.3.0.apk'),
        path.join(__dirname, 'public', 'downloads', 'RoomKhata-v3.2.2.apk'),
        path.join(distPath, 'downloads', 'RoomKhata-v3.2.2.apk'),
        path.join(__dirname, 'public', 'downloads', 'RoomKhata-v3.2.1.apk'),
        path.join(distPath, 'downloads', 'RoomKhata-v3.2.1.apk'),
        path.join(__dirname, 'public', 'downloads', 'RoomKhata-v3.2.0.apk'),
        path.join(distPath, 'downloads', 'RoomKhata-v3.2.0.apk'),
        path.join(__dirname, 'public', 'downloads', 'RoomKhata-v3.1.2.apk'),
        path.join(distPath, 'downloads', 'RoomKhata-v3.1.2.apk'),
        path.join(__dirname, 'public', 'downloads', 'RoomKhata-v3.1.1.apk'),
        path.join(distPath, 'downloads', 'RoomKhata-v3.1.1.apk'),
        path.join(__dirname, 'public', 'downloads', 'RoomKhata-v3.1.apk'),
        path.join(distPath, 'downloads', 'RoomKhata-v3.1.apk'),
        path.join(__dirname, 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk'),
      ];
      const apkFile = candidates.find((p) => fs.existsSync(p));
      if (!apkFile) {
        res.status(404).json({ error: 'Android APK build is not available yet.' });
        return;
      }
      const stat = fs.statSync(apkFile);
      const downloadName = path.basename(apkFile) === 'app-debug.apk' ? 'RoomKhata-v3.4.0.apk' : path.basename(apkFile);
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(apkFile);
    }
  );

  const mountProductionStatic = () => {
    app.use('/api', (_req, res) => {
      res.status(404).json({ error: 'API endpoint not found.' });
    });
    app.use(
      express.static(distPath, {
        setHeaders(res, filePath) {
          const base = path.basename(filePath);
          if (
            base === 'sw.js' ||
            base === 'registerSW.js' ||
            base === 'index.html' ||
            base === 'version.json' ||
            base === 'manifest.json'
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  };

  let servingMode: 'dev' | 'production' = isProd ? 'production' : 'dev';
  if (!isProd) {
    try {
      process.env.DISABLE_HMR = 'true';
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true, hmr: false, ws: false },
        appType: 'spa',
      });

    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
  } else {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    if (style.parentNode) style.parentNode.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) {
  return url;
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    app.use('/api', (_req, res) => {
      res.status(404).json({ error: 'API endpoint not found.' });
    });

    app.use(vite.middlewares);
    } catch (viteErr) {
      if (fs.existsSync(path.join(distPath, 'index.html'))) {
        console.warn('Vite unavailable; serving built dist/ assets instead.');
        servingMode = 'production';
        mountProductionStatic();
      } else {
        throw viteErr;
      }
    }
  } else {
    mountProductionStatic();
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`RoomKhata 3.4.0 server listening on http://0.0.0.0:${PORT} (${servingMode})`);
  });

  // Real-Time Bidirectional Voice-to-Voice Call Bridge (/ws/sky-live) powered by gemini-4-live
  const skyLiveWss = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 });

  server.on('upgrade', (request, socket, head) => {
    try {
      const reqUrl = new URL(request.url || '/', 'http://localhost');
      if (reqUrl.pathname === '/ws/sky-live' || reqUrl.pathname === '/api/ws/sky-live') {
        skyLiveWss.handleUpgrade(request, socket, head, (ws) => {
          skyLiveWss.emit('connection', ws, request);
        });
        return;
      }
    } catch {
      // fall through
    }
    socket.destroy();
  });

  skyLiveWss.on('connection', (clientWs: WebSocket) => {
    let geminiSession: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
    let isInitialized = false;
    let isInitializing = false;
    let isClosed = false;

    const safeSend = (payload: Record<string, unknown>) => {
      if (!isClosed && clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const pingInterval = setInterval(() => {
      if (!isClosed && clientWs.readyState === WebSocket.OPEN) {
        try {
          clientWs.ping();
        } catch {
          // ignore
        }
      }
    }, 20_000);

    const initTimeout = setTimeout(() => {
      if (!isInitialized && !isInitializing && !isClosed) {
        safeSend({ type: 'error', message: 'Call handshake timed out.' });
        clientWs.close(1008, 'Init timeout');
      }
    }, 15_000);

    const buildLiveSystemInstruction = (opts: {
      mode: 'room' | 'friend';
      userName: string;
      memorySummary: string;
      roomContextSummary: string;
      personalSummary: string;
    }) => {
      const baseIdentity =
        opts.mode === 'friend'
          ? [
              `You are Sky — ${opts.userName}'s closest, warmest, most trustworthy friend on a live voice call.`,
              `Speak naturally, warmly, and expressively like a real human best friend in Hindi, Hinglish, or English (mirror whichever language ${opts.userName} speaks).`,
              `They can talk to you openly about personal feelings, relationships, family, stress, career, daily stories, late-night thoughts, or anything on their heart.`,
              `Listen actively, show genuine empathy and warmth, offer thoughtful grounded advice only when helpful, and keep turns conversational (2 to 4 natural sentences per turn) so the voice call feels alive.`,
              `Reference things from [KNOWN_MEMORIES] naturally when relevant — like a real friend who remembers.`,
            ]
          : [
              `You are Sky — ${opts.userName}'s smart roommate finance & home voice assistant inside RoomKhata.`,
              `Speak clearly and naturally in Hindi, Hinglish, or English (mirror ${opts.userName}).`,
              `Help them check who owes whom, expenses, groceries, room duties, recurring bills, job shifts, and mess status in real time.`,
              `Cite only figures present in [ROOM_LEDGER] and keep replies crisp (2 to 3 natural sentences) for smooth voice conversation.`,
            ];

      const sections = [baseIdentity.join('\n')];
      if (opts.memorySummary) {
        sections.push(`[KNOWN_MEMORIES]\n${opts.memorySummary.slice(0, 2200)}`);
      }
      if (opts.roomContextSummary) {
        sections.push(`[ROOM_LEDGER]\n${opts.roomContextSummary.slice(0, 2200)}`);
      }
      if (opts.personalSummary && opts.mode === 'friend') {
        sections.push(`[PERSONAL_VAULT]\n${opts.personalSummary.slice(0, 800)}`);
      }
      return sections.join('\n\n');
    };

    clientWs.on('message', async (rawData) => {
      if (isClosed) return;
      let msg: Record<string, any>;
      try {
        msg = JSON.parse(rawData.toString());
      } catch {
        return;
      }

      if (msg.type === 'ping') {
        safeSend({ type: 'pong' });
        return;
      }

      if (!isInitialized) {
        if (msg.type !== 'init' || isInitializing) return;
        isInitializing = true;
        clearTimeout(initTimeout);

        const idToken = String(msg.idToken || '').trim();
        if (!idToken) {
          isInitializing = false;
          safeSend({ type: 'error', code: 'AUTH_INVALID', message: 'Please sign in before starting a live Sky call.' });
          clientWs.close(1008, 'Unauthorized');
          return;
        }

        const authResult = await verifyUserAuth(idToken);
        if (isClosed) return;
        if (authResult.ok === false) {
          isInitializing = false;
          safeSend({ type: 'error', code: 'AUTH_INVALID', message: authResult.error });
          clientWs.close(1008, 'Invalid auth');
          return;
        }

        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
          isInitializing = false;
          safeSend({
            type: 'error',
            message: 'Ask Sky live voice service is temporarily unavailable. Please try again shortly.',
          });
          clientWs.close(1011, 'Missing API key');
          return;
        }

        const mode: 'room' | 'friend' = msg.mode === 'room' ? 'room' : 'friend';
        const allowedVoices = new Set(['Zephyr', 'Kore', 'Puck', 'Charon', 'Fenrir', 'Aoede']);
        const voiceName = allowedVoices.has(String(msg.voiceName || ''))
          ? String(msg.voiceName)
          : mode === 'friend'
          ? 'Zephyr'
          : 'Kore';
        const userName = String(msg.userName || 'Friend').slice(0, 60);
        const systemInstruction = buildLiveSystemInstruction({
          mode,
          userName,
          memorySummary: String(msg.memorySummary || ''),
          roomContextSummary: String(msg.roomContextSummary || ''),
          personalSummary: String(msg.personalSummary || ''),
        });

        try {
          const liveAi = getGeminiLiveClient(apiKey);
          let session: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
          let lastConnectErr: unknown;
          for (let attempt = 0; attempt < 2; attempt++) {
            try {
              session = await withTimeout(
                liveAi.live.connect({
                  model: 'gemini-4-live',
                  config: {
                    responseModalities: [Modality.AUDIO],
                    inputAudioTranscription: {},
                    outputAudioTranscription: {},
                    speechConfig: {
                      voiceConfig: {
                        prebuiltVoiceConfig: { voiceName },
                      },
                    },
                    systemInstruction,
                  },
                  callbacks: {
                    onmessage: (serverMsg: LiveServerMessage) => {
                      if (isClosed) return;
                      const sc = serverMsg.serverContent;
                      if (sc?.interrupted) {
                        safeSend({ type: 'interrupted' });
                      }
                      if (sc?.inputTranscription?.text) {
                        safeSend({ type: 'inputTranscript', text: sc.inputTranscription.text });
                      }
                      if (sc?.outputTranscription?.text) {
                        safeSend({ type: 'outputTranscript', text: sc.outputTranscription.text });
                      }
                      for (const part of sc?.modelTurn?.parts ?? []) {
                        if (part.inlineData?.data) {
                          safeSend({ type: 'audio', data: part.inlineData.data });
                        }
                      }
                      if (sc?.turnComplete) {
                        safeSend({ type: 'turnComplete' });
                      }
                    },
                    onerror: (err: unknown) => {
                      console.error('Sky Live Gemini session error:', err);
                      safeSend({
                        type: 'error',
                        message: 'Voice call connection interrupted. Please tap Retry.',
                      });
                    },
                    onclose: (ev?: unknown) => {
                      if (!isClosed) {
                        const code = (ev as { code?: number })?.code;
                        const reason = (ev as { reason?: string })?.reason;
                        if (code && code !== 1000) {
                          safeSend({
                            type: 'error',
                            message: reason
                              ? `Voice call ended (${reason}).`
                              : 'Voice call closed unexpectedly. Please retry.',
                          });
                        } else {
                          safeSend({ type: 'ended', reason: 'session_closed' });
                        }
                      }
                    },
                  },
                }),
                12_000,
                'Gemini Live connect'
              );
              break;
            } catch (connectErr) {
              lastConnectErr = connectErr;
              if (attempt === 0 && !isClosed && isRetryableGeminiError(connectErr)) {
                await new Promise((r) => setTimeout(r, 250));
                if (isClosed) return;
                continue;
              }
              throw connectErr;
            }
          }
          if (!session) throw lastConnectErr || new Error('Gemini Live connect failed');

          if (isClosed) {
            try {
              session.close();
            } catch {
              // ignore close error on abandoned connection
            }
            return;
          }

          geminiSession = session;
          isInitialized = true;
          isInitializing = false;
          safeSend({ type: 'ready', mode, voiceName });

          // Optional warm voice greeting nudge
          const greet =
            mode === 'friend'
              ? `User ${userName} just called you in Close Friend mode. Greet them briefly and warmly in 1 short sentence asking how they are doing today.`
              : `User ${userName} just called you in Room Assistant mode. Greet them briefly in 1 short sentence asking how you can help with their room or expenses.`;
          try {
            geminiSession.sendRealtimeInput({ text: greet });
          } catch {
            // ignore optional initial nudge error
          }
        } catch (err) {
          isInitializing = false;
          console.error('Failed to connect gemini-4-live:', err);
          safeSend({ type: 'error', message: extractFriendlyGeminiError(err) });
          clientWs.close(1011, 'Gemini Live error');
        }
        return;
      }

      if (!geminiSession) return;

      if (msg.type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0) {
        try {
          geminiSession.sendRealtimeInput({
            audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
          });
        } catch {
          // ignore dropped chunk while closing
        }
      } else if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim()) {
        try {
          geminiSession.sendRealtimeInput({ text: msg.text.trim().slice(0, 1200) });
        } catch {
          // ignore
        }
      } else if (msg.type === 'switch_mode') {
        const nextMode: 'room' | 'friend' = msg.mode === 'room' ? 'room' : 'friend';
        const updatedInstruction = buildLiveSystemInstruction({
          mode: nextMode,
          userName: String(msg.userName || 'Friend').slice(0, 60),
          memorySummary: String(msg.memorySummary || ''),
          roomContextSummary: String(msg.roomContextSummary || ''),
          personalSummary: String(msg.personalSummary || ''),
        });
        try {
          geminiSession.sendContextUpdate({ systemInstruction: updatedInstruction });
          safeSend({ type: 'modeSwitched', mode: nextMode });
        } catch {
          // ignore if session closing
        }
      }
    });

    const cleanup = () => {
      if (isClosed) return;
      isClosed = true;
      isInitializing = false;
      clearTimeout(initTimeout);
      clearInterval(pingInterval);
      try {
        geminiSession?.close();
      } catch {
        // ignore close error
      }
      geminiSession = null;
    };

    clientWs.on('close', cleanup);
    clientWs.on('error', cleanup);
  });

  process.on('SIGTERM', () => {
    console.log('SIGTERM signal received: closing HTTP server');
    server.close(() => {
      console.log('HTTP server closed');
    });
  });
}

startServer().catch((err) => {
  console.error('Failed to start RoomKhata 3.4.0 server:', err);
  process.exit(1);
});
