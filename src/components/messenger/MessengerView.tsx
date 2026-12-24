import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useSubscription } from '../../context/SubscriptionContext';
import { triggerHaptic } from '../../lib/haptics';
import { formatINR } from '../../lib/currency';
import { compressImageFile } from '../../lib/imageCompressor';
import { computeRoomSpendInsights } from '../../lib/spendInsights';
import { settlementService } from '../../services/settlementService';
import {
  AskSkyOrbAvatar,
  AskSkyStreamingBubble,
  AskSkyStarterHero,
  AskSkyWaveEqualizer,
} from './AskSkyVisuals';
import { AskSkyActionCards } from './AskSkyActionCards';
import { UPIQRCodeModal } from '../settlements/UPIQRCodeModal';
import {
  messengerService,
  ROOM_THREAD_ID,
  getAskSkyThreadId,
  isAskSkyThreadId,
  getDmThreadId,
  getMessageThreadId,
} from '../../services/messengerService';
import {
  AskSkyMode,
  AskSkyAudioData,
  AskSkyImageData,
  blobToAudioData,
  urlToAudioData,
  dataUrlToImageData,
  buildLiveRoomContext,
  streamAskSky,
  synthesizeAskSkyVoice,
  detectVoiceReplyRequest,
  inferAppLinksForPrompt,
} from '../../services/askSkyService';
import { ADMIN_OWNER_EMAIL, getPreferredWebOrigin, isNativeOrBundledShell } from '../../services/apiBase';
import { openExternalBrowserUrl } from '../../lib/appPermissions';
import { storyService, filterActiveStories } from '../../services/storyService';
import { formatBytes, formatDuration } from '../../lib/videoStorage';
import {
  AiMessageLink,
  AskSkyProposedAction,
  ChatPresence,
  DebtRelation,
  MessageReplyTo,
  RoomMessage,
  RoomStory,
} from '../../types';
import { MemberAvatar } from '../common/MemberAvatar';
import { PollCreatorModal } from './PollCreatorModal';
import { MediaVaultDrawer } from './MediaVaultDrawer';
import { AddStoryModal } from '../stories/AddStoryModal';
import { StoryViewerModal } from '../stories/StoryViewerModal';
import {
  Send,
  Mic,
  Square,
  Trash2,
  Plus,
  Image as ImageIcon,
  FileText,
  Download,
  X,
  Reply,
  Search,
  Check,
  CheckCheck,
  Play,
  Pause,
  SmilePlus,
  Sparkles,
  MessageCircle,
  Loader2,
  Maximize2,
  Minimize2,
  Paperclip,
  Pin,
  Pencil,
  Copy,
  BarChart3,
  FolderOpen,
  ArrowLeft,
  ArrowDown,
  Users,
  AtSign,
  Camera,
  Zap,
  Brain,
  Volume2,
  ArrowUpRight,
  RotateCcw,
  PhoneCall,
  ExternalLink,
} from 'lucide-react';

interface Props {
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (msg: string) => void;
  onNavigateToTab?: (tab: string) => void;
  onOpenSkyCall?: (mode?: 'friend' | 'room') => void;
  onOpenMemoryVault?: () => void;
  onImmersiveChange?: (immersive: boolean) => void;
  skyMemorySummary?: string;
  personalWalletSummary?: string;
}

type SidebarFilter = 'all' | 'unread' | 'mentions';

const QUICK_REACTIONS = ['❤️', '👍', '😂', '🔥', '👏'];
const STORY_QUICK_REACTIONS = ['❤️', '👏', '😂', '🔥', '😍'];
const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024;
const ONLINE_WINDOW_MS = 2 * 60 * 1000;
const TYPING_WINDOW_MS = 5 * 1000;

function formatChatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function formatDateLabel(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const todayStr = now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);

  if (date.toDateString() === todayStr) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
}

function getFileExtension(name?: string): string {
  if (!name || !name.includes('.')) return 'FILE';
  return name.split('.').pop()?.toUpperCase().slice(0, 5) || 'FILE';
}

function getPreviewText(msg: RoomMessage): string {
  if (msg.mediaType === 'image') return msg.text ? `📷 ${msg.text}` : '📷 HD Photo';
  if (msg.mediaType === 'voice')
    return `🎤 Voice note (${formatDuration(msg.durationSec || 0)})`;
  if (msg.mediaType === 'file') return `📎 ${msg.fileName || 'File attachment'}`;
  if (msg.mediaType === 'poll') return `📊 Poll: ${msg.pollQuestion || 'Vote now'}`;
  return msg.text || '';
}

function getSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

function isMessageMentioningUser(
  msg: RoomMessage,
  myUid: string,
  myName: string
): boolean {
  if (!myUid || msg.senderUid === myUid) return false;
  if (msg.mentions && (msg.mentions.includes(myUid) || msg.mentions.includes('all'))) {
    return true;
  }
  const textLower = (msg.text || '').toLowerCase();
  if (!textLower) return false;
  if (textLower.includes('@all') || textLower.includes('@everyone')) return true;
  const firstWord = myName.trim().split(/\s+/)[0]?.toLowerCase();
  if (firstWord && firstWord.length >= 2 && textLower.includes(`@${firstWord}`)) {
    return true;
  }
  return false;
}

/* ============================================================================
 * Rich Clean Message & AI Markdown Formatter (Safe JSX — Bold, Lists, Code, @Mentions)
 * ============================================================================ */
function renderInlineTokens(
  segment: string,
  isMe: boolean,
  isDark: boolean,
  keyPrefix: string
): React.ReactNode[] {
  const tokenRegex = /(\*\*[^*\n]+\*\*|`[^`\n]+`|@[A-Za-z0-9_.\-]+)/g;
  const parts = segment.split(tokenRegex);
  return parts.map((part, i) => {
    if (!part) return null;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-b-${i}`} className="font-bold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={`${keyPrefix}-c-${i}`}
          className={`font-mono text-[12px] px-1.5 py-0.5 rounded-md ${
            isMe
              ? 'bg-[#151126]/12 text-[#151126]'
              : isDark
              ? 'bg-white/10 text-[#F49A6A]'
              : 'bg-slate-900/[0.06] text-[#35265E]'
          }`}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('@') && part.length > 1) {
      return (
        <span
          key={`${keyPrefix}-m-${i}`}
          className={`font-bold px-1 py-0.2 rounded-md ${
            isMe
              ? 'bg-[#4B3A82]/16 text-[#2E2158]'
              : isDark
              ? 'bg-[#7A61B8]/25 text-[#D7CEEE]'
              : 'bg-[#6C52B4]/12 text-[#4B3A82]'
          }`}
        >
          {part}
        </span>
      );
    }
    return <React.Fragment key={`${keyPrefix}-t-${i}`}>{part}</React.Fragment>;
  });
}

const RichMessageText: React.FC<{
  text: string;
  isMe: boolean;
  isDark: boolean;
}> = ({ text, isMe, isDark }) => {
  const lines = text.split('\n');
  const hasStructuredBlocks =
    lines.length > 1 ||
    /(^|\n)\s*(#{1,3}\s|[-*•]\s|\d+\.\s)|\*\*[^*\n]+\*\*|`[^`\n]+`/m.test(text);

  if (!hasStructuredBlocks) {
    return (
      <p className="text-[13.5px] sm:text-[14px] leading-relaxed whitespace-pre-wrap break-words">
        {renderInlineTokens(text, isMe, isDark, 'plain')}
      </p>
    );
  }

  return (
    <div className="text-[13.5px] sm:text-[14px] leading-relaxed space-y-1 break-words">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trimEnd();
        if (!line.trim()) {
          return <div key={`sp-${idx}`} className="h-1" />;
        }

        const headingMatch = line.match(/^\s*#{1,3}\s+(.+)$/);
        if (headingMatch) {
          return (
            <p key={`h-${idx}`} className="font-extrabold text-[13.5px] sm:text-[14.5px] pt-0.5">
              {renderInlineTokens(headingMatch[1], isMe, isDark, `h-${idx}`)}
            </p>
          );
        }

        const bulletMatch = line.match(/^\s*[-*•]\s+(.+)$/);
        if (bulletMatch) {
          return (
            <div key={`ul-${idx}`} className="flex items-start gap-2 pl-0.5">
              <span
                className={`mt-2 w-1.5 h-1.5 rounded-full shrink-0 ${
                  isMe ? 'bg-[#3A2D6E]' : isDark ? 'bg-[#F49A6A]' : 'bg-[#6C52B4]'
                }`}
              />
              <span className="flex-1 min-w-0">
                {renderInlineTokens(bulletMatch[1], isMe, isDark, `ul-${idx}`)}
              </span>
            </div>
          );
        }

        const numMatch = line.match(/^\s*(\d+\.)\s+(.+)$/);
        if (numMatch) {
          return (
            <div key={`ol-${idx}`} className="flex items-start gap-1.5 pl-0.5">
              <span
                className={`font-mono text-[12px] font-bold mt-[2px] shrink-0 tabular-nums ${
                  isMe ? 'text-[#3A2D6E]' : isDark ? 'text-[#F49A6A]' : 'text-[#6C52B4]'
                }`}
              >
                {numMatch[1]}
              </span>
              <span className="flex-1 min-w-0">
                {renderInlineTokens(numMatch[2], isMe, isDark, `ol-${idx}`)}
              </span>
            </div>
          );
        }

        return (
          <p key={`p-${idx}`} className="whitespace-pre-wrap">
            {renderInlineTokens(line, isMe, isDark, `p-${idx}`)}
          </p>
        );
      })}
    </div>
  );
};

/* ============================================================================
 * Voice Message Bubble Player Component
 * ============================================================================ */
const VoiceBubblePlayer: React.FC<{
  roomId: string;
  msg: RoomMessage;
  isMe: boolean;
  isDark: boolean;
  onError: (err: string) => void;
}> = ({ roomId, msg, isMe, isDark, onError }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string>(msg.mediaUrl || '');
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(msg.durationSec || 0);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.5 | 2>(1);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const bars = useMemo(() => {
    if (msg.waveform && msg.waveform.length >= 12) {
      return msg.waveform.slice(0, 26);
    }
    return [
      0.28, 0.55, 0.42, 0.8, 0.65, 0.9, 0.48, 0.72, 0.38, 0.85, 0.6, 0.45,
      0.76, 0.92, 0.52, 0.68, 0.4, 0.78, 0.58, 0.34, 0.62, 0.44, 0.5, 0.3,
    ];
  }, [msg.waveform]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const ensureAudioElement = async (): Promise<HTMLAudioElement | null> => {
    if (audioRef.current) return audioRef.current;

    let resolvedUrl = audioUrl;
    if (!resolvedUrl) {
      setIsLoading(true);
      try {
        resolvedUrl = await messengerService.loadMessageMediaUrl(roomId, msg);
        setAudioUrl(resolvedUrl);
      } catch (err: any) {
        onError(err?.message || 'Could not load voice note');
        setIsLoading(false);
        return null;
      }
      setIsLoading(false);
    }

    if (!resolvedUrl) return null;

    const audio = new Audio(resolvedUrl);
    audio.playbackRate = playbackRate;
    audio.onloadedmetadata = () => {
      if (audio.duration && isFinite(audio.duration)) {
        setDuration(audio.duration);
      }
    };
    audio.ontimeupdate = () => {
      const total =
        audio.duration && isFinite(audio.duration) ? audio.duration : duration || 1;
      setCurrentTime(audio.currentTime);
      setProgress(Math.min(100, (audio.currentTime / total) * 100));
    };
    audio.onended = () => {
      setIsPlaying(false);
      setProgress(0);
      setCurrentTime(0);
    };
    audio.onerror = () => {
      setIsPlaying(false);
      onError('Unable to play this voice format on this device.');
    };

    audioRef.current = audio;
    return audio;
  };

  const togglePlay = async () => {
    triggerHaptic('light');
    if (isPlaying && audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
      return;
    }

    const audio = await ensureAudioElement();
    if (!audio) return;

    try {
      await audio.play();
      setIsPlaying(true);
    } catch {
      onError('Playback blocked by browser. Tap again to play.');
    }
  };

  const cycleRate = () => {
    triggerHaptic('selection');
    const next: 1 | 1.5 | 2 = playbackRate === 1 ? 1.5 : playbackRate === 1.5 ? 2 : 1;
    setPlaybackRate(next);
    if (audioRef.current) {
      audioRef.current.playbackRate = next;
    }
  };

  const handleBarSeek = async (idx: number) => {
    const audio = await ensureAudioElement();
    if (!audio || !audio.duration || !isFinite(audio.duration)) return;
    const ratio = idx / bars.length;
    audio.currentTime = ratio * audio.duration;
    setProgress(ratio * 100);
    setCurrentTime(audio.currentTime);
  };

  return (
    <div className="flex items-center gap-2.5 min-w-[215px] sm:min-w-[250px] py-0.5">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          togglePlay();
        }}
        disabled={isLoading}
        aria-label={isPlaying ? 'Pause voice note' : 'Play voice note'}
        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer ${
          isMe
            ? 'bg-[#2E2158]/85 hover:bg-[#2E2158] text-white'
            : isDark
            ? 'bg-[#4B3A82] hover:bg-[#5A469B] text-white'
            : 'bg-[#6C52B4] hover:bg-[#5A42A0] text-white shadow-xs'
        }`}
      >
        {isLoading ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : isPlaying ? (
          <Pause className="w-4 h-4 fill-current" />
        ) : (
          <Play className="w-4 h-4 fill-current ml-0.5" />
        )}
      </button>

      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex items-center gap-[2.5px] h-7 cursor-pointer">
          {bars.map((amp, idx) => {
            const barPct = ((idx + 1) / bars.length) * 100;
            const active = progress >= barPct - 2;
            return (
              <div
                key={idx}
                onClick={(e) => {
                  e.stopPropagation();
                  handleBarSeek(idx);
                }}
                style={{ height: `${Math.max(18, Math.round(amp * 100))}%` }}
                className={`flex-1 rounded-full transition-colors duration-150 ${
                  active
                    ? isMe
                      ? 'bg-[#2E2158]'
                      : isDark
                      ? 'bg-[#F49A6A]'
                      : 'bg-[#6C52B4]'
                    : isMe
                    ? 'bg-[#2E2158]/28'
                    : isDark
                    ? 'bg-[#161324]/25'
                    : 'bg-slate-400/45'
                }`}
              />
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[10px] font-mono tabular-nums">
          <span className={isMe ? 'text-[#2E2158]/80' : 'text-[#5A5270]'}>
            {isPlaying || currentTime > 0
              ? formatDuration(currentTime)
              : formatDuration(duration)}
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              cycleRate();
            }}
            className={`px-1.5 py-0.2 rounded-md font-bold cursor-pointer transition-colors ${
              isMe
                ? 'bg-[#2E2158]/15 hover:bg-[#2E2158]/25 text-[#151126]'
                : isDark
                ? 'bg-[#161324]/10 hover:bg-[#161324]/18 text-[#161324]'
                : 'bg-slate-900/8 hover:bg-slate-900/12 text-slate-700'
            }`}
          >
            {playbackRate}x
          </button>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 144Hz Compositor-Driven Drag-Left-to-Reply Message Wrapper
 * ============================================================================ */
const REPLY_TRIGGER_PX = 52;
const REPLY_MAX_DRAG_PX = 84;

const SwipeToReplyBubble: React.FC<{
  msg: RoomMessage;
  isMe: boolean;
  onTriggerReply: (msg: RoomMessage) => void;
  children: React.ReactNode;
}> = ({ msg, isMe, onTriggerReply, children }) => {
  const rowRef = useRef<HTMLDivElement>(null);
  const cueRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const dxRef = useRef(0);

  const dragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    startTime: number;
    locked: 'horizontal' | 'vertical' | null;
    crossed: boolean;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    startTime: 0,
    locked: null,
    crossed: false,
  });

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const applyFrame = (dx: number, immediate: boolean, activeCue: boolean) => {
    dxRef.current = dx;
    const el = rowRef.current;
    const cueEl = cueRef.current;
    if (el) {
      el.style.transition = immediate
        ? 'none'
        : 'transform 220ms cubic-bezier(0.18, 1.22, 0.32, 1)';
      el.style.transform = `translate3d(${dx}px, 0, 0)`;
    }
    if (cueEl) {
      const progress = Math.min(1, Math.abs(dx) / REPLY_TRIGGER_PX);
      cueEl.style.transition = immediate ? 'none' : 'opacity 180ms ease, transform 180ms ease';
      cueEl.style.opacity = String(progress);
      cueEl.style.transform = `translate3d(${Math.max(-22, dx * 0.25)}px, -50%, 0) scale(${
        activeCue ? 1.16 : 0.72 + progress * 0.28
      })`;
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, textarea, a, [data-no-reply-drag="true"]')) {
      return;
    }

    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      locked: null,
      crossed: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;

    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;

    if (d.locked === null) {
      if (Math.abs(dx) < 7 && Math.abs(dy) < 7) return;
      if (Math.abs(dy) * 1.15 >= Math.abs(dx) || dx >= 0) {
        // Vertical scroll or right drag: release immediately
        d.locked = 'vertical';
        d.active = false;
        return;
      }
      d.locked = 'horizontal';
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore unsupported pointer capture
      }
    }

    if (d.locked !== 'horizontal') return;

    // Smooth rubber-band damping beyond REPLY_TRIGGER_PX
    const rawLeft = Math.min(0, dx);
    const absLeft = Math.abs(rawLeft);
    const damped =
      absLeft <= REPLY_TRIGGER_PX
        ? rawLeft
        : -(REPLY_TRIGGER_PX + (absLeft - REPLY_TRIGGER_PX) * 0.35);
    const clamped = Math.max(-REPLY_MAX_DRAG_PX, damped);
    const crossed = Math.abs(clamped) >= REPLY_TRIGGER_PX;

    if (crossed && !d.crossed) {
      d.crossed = true;
      triggerHaptic('selection');
    } else if (!crossed && d.crossed) {
      d.crossed = false;
    }

    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      applyFrame(clamped, true, crossed);
    });
  };

  const handlePointerFinish = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;

    d.active = false;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    if (d.locked !== 'horizontal') {
      d.locked = null;
      return;
    }

    d.locked = null;
    const rawDx = e.clientX - d.startX;
    const elapsed = Math.max(16, performance.now() - d.startTime);
    const velocity = Math.abs(rawDx) / elapsed;
    const shouldReply =
      Math.abs(dxRef.current) >= REPLY_TRIGGER_PX ||
      (rawDx < -24 && velocity >= 0.45);

    applyFrame(0, false, false);

    if (shouldReply) {
      triggerHaptic('medium');
      onTriggerReply(msg);
    }
  };

  return (
    <div
      data-no-tab-swipe="true"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerFinish}
      onPointerCancel={handlePointerFinish}
      style={{ touchAction: 'pan-y' }}
      className={`relative flex items-end w-full select-none ${
        isMe ? 'justify-end' : 'justify-start'
      }`}
    >
      {/* Revealed Right-Edge Reply Icon Indicator */}
      <div
        ref={cueRef}
        aria-hidden="true"
        style={{ opacity: 0, transform: 'translate3d(0, -50%, 0) scale(0.7)' }}
        className="pointer-events-none absolute right-2 top-1/2 z-0 w-9 h-9 rounded-full bg-[#0A84FF]/15 border border-[#0A84FF]/40 text-[#0A84FF] flex items-center justify-center shadow-sm will-change-transform"
      >
        <Reply className="w-4 h-4" />
      </div>

      <div
        ref={rowRef}
        className={`relative z-10 will-change-transform flex items-end gap-1.5 max-w-[88%] sm:max-w-[74%] ${
          isMe ? 'flex-row-reverse' : 'flex-row'
        }`}
      >
        {children}
      </div>
    </div>
  );
};

/* ============================================================================
 * Main MessengerView Component (Frosted Split-Pane Messenger + Ask Sky AI)
 * ============================================================================ */
export const MessengerView: React.FC<Props> = ({
  onNotifySuccess,
  onNotifyError,
  onNavigateToTab,
  onOpenSkyCall,
  onOpenMemoryVault,
  onImmersiveChange,
  skyMemorySummary,
  personalWalletSummary,
}) => {
  const {
    room,
    roomId,
    members,
    expenses,
    personalDues,
    attendanceRecords,
    messAttendanceRecords,
    salarySettings,
    financialSummary,
    isAdmin,
  } = useRoom();
  const { currentUser, userProfile } = useAuth();
  const { isDark } = useTheme();
  const { budgetSettings } = useSubscription();

  const myUid = currentUser?.uid || '';
  const myName = userProfile?.name || currentUser?.displayName || 'Roommate';
  const myPhoto = userProfile?.photoURL || currentUser?.photoURL || undefined;
  const askSkyThreadId = useMemo(
    () => (myUid ? getAskSkyThreadId(myUid) : 'ai_sky_guest'),
    [myUid]
  );

  // Messages & Live Presence & Stories
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [stories, setStories] = useState<RoomStory[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(true);
  const [presenceMap, setPresenceMap] = useState<Record<string, ChatPresence>>({});
  const [clockTick, setClockTick] = useState(() => Date.now());

  // Messenger Stories (WhatsApp-style Status) State
  const [isAddStoryOpen, setIsAddStoryOpen] = useState(false);
  const [isStoryViewerOpen, setIsStoryViewerOpen] = useState(false);
  const [selectedStoryId, setSelectedStoryId] = useState<string | undefined>(undefined);
  const [reactTargetStoryId, setReactTargetStoryId] = useState<string | null>(null);

  // Navigation & Sidebar Filtering
  const [activeThreadId, setActiveThreadId] = useState<string>(ROOM_THREAD_ID);
  const [mobileScreen, setMobileScreen] = useState<'list' | 'chat'>('list');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [sidebarFilter, setSidebarFilter] = useState<SidebarFilter>('all');
  const [sidebarSearch, setSidebarSearch] = useState('');

  const [isBelowMd, setIsBelowMd] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : true
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsBelowMd(mq.matches);
    sync();
    if (mq.addEventListener) {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    mq.addListener(sync);
    return () => mq.removeListener(sync);
  }, []);

  const isImmersive = isFullscreen || (mobileScreen === 'chat' && isBelowMd);

  useEffect(() => {
    onImmersiveChange?.(isImmersive);
    if (isImmersive) {
      document.body.setAttribute('data-rk-immersive-chat', 'true');
    } else {
      document.body.removeAttribute('data-rk-immersive-chat');
    }
    return () => {
      document.body.removeAttribute('data-rk-immersive-chat');
      onImmersiveChange?.(false);
    };
  }, [isImmersive, onImmersiveChange]);

  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFullscreen]);

  // Composer State
  const [textInput, setTextInput] = useState('');
  const [replyTo, setReplyTo] = useState<MessageReplyTo | null>(null);
  const [editingMsg, setEditingMsg] = useState<RoomMessage | null>(null);
  const [pendingMentions, setPendingMentions] = useState<string[]>([]);
  const [activeActionMsgId, setActiveActionMsgId] = useState<string | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);

  // Ask Sky AI Assistant State
  const [askSkyMode, setAskSkyMode] = useState<AskSkyMode>('fast');
  const [askSkyVoiceReply, setAskSkyVoiceReply] = useState(false);
  const [synthesizingMsgId, setSynthesizingMsgId] = useState<string | null>(null);
  const [askSkyInlineEnabled, setAskSkyInlineEnabled] = useState(false);
  const askSkyInlineRef = useRef(false);
  useEffect(() => {
    askSkyInlineRef.current = askSkyInlineEnabled;
  }, [askSkyInlineEnabled]);
  const [askSkyStreaming, setAskSkyStreaming] = useState<{
    active: boolean;
    threadId: string;
    mode: AskSkyMode;
    partialText: string;
    promptLabel: string;
  } | null>(null);
  const [askSkyNotice, setAskSkyNotice] = useState<{
    threadId: string;
    message: string;
    isPreviewGate: boolean;
  } | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [clearingAiConfirm, setClearingAiConfirm] = useState(false);
  const [clearingAiBusy, setClearingAiBusy] = useState(false);
  const [upiModalDebt, setUpiModalDebt] = useState<DebtRelation | null>(null);
  const askSkyAbortRef = useRef<AbortController | null>(null);

  // Mobile 144Hz Left-Edge Drag-Back Transition State
  const chatPaneRef = useRef<HTMLElement>(null);
  const chatSwipeRafRef = useRef<number | null>(null);
  const chatSwipeRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    startTime: number;
    locked: 'horizontal' | 'vertical' | null;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    startTime: 0,
    locked: null,
  });

  // @Mention Autocomplete
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);

  // In-Thread Search, Pinned Bar, Polls & Media Vault
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isPinnedExpanded, setIsPinnedExpanded] = useState(false);
  const [isPollModalOpen, setIsPollModalOpen] = useState(false);
  const [isVaultOpen, setIsVaultOpen] = useState(false);

  // Attachment Picker & Staged File
  const [isAttachMenuOpen, setIsAttachMenuOpen] = useState(false);
  const [stagedAttachment, setStagedAttachment] = useState<{
    kind: 'image' | 'file';
    file: File;
    previewUrl?: string;
  } | null>(null);

  // Upload Progress
  const [uploadState, setUploadState] = useState<{
    active: boolean;
    stage: string;
    percent: number;
  }>({ active: false, stage: '', percent: 0 });

  // Voice Recorder State
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [liveWaveBars, setLiveWaveBars] = useState<number[]>(
    Array.from({ length: 18 }, () => 0.25)
  );

  // HD Photo Lightbox Modal State
  const [lightboxMsg, setLightboxMsg] = useState<RoomMessage | null>(null);
  const [lightboxHdUrl, setLightboxHdUrl] = useState<string>('');
  const [lightboxLoadingPct, setLightboxLoadingPct] = useState<number>(0);
  const [isDownloadingId, setIsDownloadingId] = useState<string | null>(null);

  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [showScrollBottomBtn, setShowScrollBottomBtn] = useState(false);
  const messageRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const photoInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textInputRef = useRef<HTMLTextAreaElement>(null);
  const attachMenuRef = useRef<HTMLDivElement>(null);
  const typingThrottleRef = useRef<number>(0);
  const typingClearTimerRef = useRef<number | null>(null);

  // Voice Recorder Refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartedAtRef = useRef<number>(0);
  const capturedWaveRef = useRef<number[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserIntervalRef = useRef<number | null>(null);
  const shouldSendRecordingRef = useRef<boolean>(false);

  // Refresh clock every 15s for online/typing expiry checks
  useEffect(() => {
    const id = window.setInterval(() => setClockTick(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, []);

  // Subscribe to all room messages, presence & active stories
  useEffect(() => {
    if (!roomId) return;
    setLoadingMessages(true);
    const unsubMsgs = messengerService.subscribeMessages(
      roomId,
      (list) => {
        setMessages(list);
        setLoadingMessages(false);
      },
      (err) => {
        setLoadingMessages(false);
        onNotifyError(err.message || 'Unable to sync messages');
      }
    );

    const unsubPresence = messengerService.subscribePresence(roomId, setPresenceMap);
    const unsubStories = storyService.subscribeStories(
      roomId,
      (list) => setStories(list),
      (err) => console.warn('Messenger stories sync warning:', err)
    );

    return () => {
      unsubMsgs();
      unsubPresence();
      unsubStories();
    };
  }, [roomId]);

  // Active stories strictly < 24 hours
  const activeStories = useMemo(
    () => filterActiveStories(stories, clockTick),
    [stories, clockTick]
  );

  const myActiveStories = useMemo(
    () => activeStories.filter((s) => s.authorUid === myUid),
    [activeStories, myUid]
  );

  const otherStoryAuthors = useMemo(() => {
    const map = new Map<string, RoomStory[]>();
    activeStories.forEach((s) => {
      if (s.authorUid === myUid) return;
      if (!map.has(s.authorUid)) map.set(s.authorUid, []);
      map.get(s.authorUid)!.push(s);
    });
    const list = Array.from(map.entries()).map(([authorUid, authorStories]) => {
      const m = members.find((mem) => mem.uid === authorUid);
      const allViewed = authorStories.every((s) => s.viewedBy?.includes(myUid));
      return {
        authorUid,
        authorName: m?.name || authorStories[0]?.authorName || 'Roommate',
        authorPhotoURL: m?.photoURL || authorStories[0]?.authorPhotoURL,
        stories: authorStories,
        latestStory: authorStories[0],
        allViewed,
      };
    });
    list.sort((a, b) => Number(a.allViewed) - Number(b.allViewed));
    return list;
  }, [activeStories, members, myUid]);

  const activeReactStory = useMemo(() => {
    if (otherStoryAuthors.length === 0) return null;
    if (reactTargetStoryId) {
      const found = activeStories.find(
        (s) => s.id === reactTargetStoryId && s.authorUid !== myUid
      );
      if (found) return found;
    }
    return otherStoryAuthors[0].latestStory;
  }, [otherStoryAuthors, reactTargetStoryId, activeStories, myUid]);

  const handleQuickStoryReact = async (story: RoomStory, emoji: string) => {
    if (!roomId || !myUid) return;
    triggerHaptic('medium');
    try {
      await storyService.addReaction(roomId, story.id, {
        uid: myUid,
        userName: myName,
        emoji,
        createdAt: new Date().toISOString(),
      });
      if (story.authorUid !== myUid) {
        await messengerService.sendTextMessage(roomId, {
          threadId: getDmThreadId(myUid, story.authorUid),
          senderUid: myUid,
          senderName: myName,
          senderPhotoURL: myPhoto,
          text: `Reacted ${emoji} to your story`,
        });
      }
      onNotifySuccess(`Sent ${emoji} to ${story.authorName}'s story!`);
    } catch (err: any) {
      onNotifyError(err?.message || 'Could not send story reaction');
    }
  };

  // Publish my online presence heartbeat
  useEffect(() => {
    if (!roomId || !myUid) return;
    messengerService.updatePresence(roomId, {
      uid: myUid,
      name: myName,
      photoURL: myPhoto,
    });

    const interval = window.setInterval(() => {
      messengerService.updatePresence(roomId, {
        uid: myUid,
        name: myName,
        photoURL: myPhoto,
      });
    }, 45000);

    return () => window.clearInterval(interval);
  }, [roomId, myUid, myName, myPhoto]);

  // Broadcast live typing status throttled
  const notifyTyping = useCallback(
    (isTyping: boolean) => {
      if (!roomId || !myUid) return;
      const now = Date.now();
      if (typingClearTimerRef.current) {
        window.clearTimeout(typingClearTimerRef.current);
        typingClearTimerRef.current = null;
      }

      if (!isTyping) {
        messengerService.updatePresence(roomId, {
          uid: myUid,
          name: myName,
          photoURL: myPhoto,
          typingThreadId: '',
          typingAt: '',
        });
        return;
      }

      if (now - typingThrottleRef.current > 2000) {
        typingThrottleRef.current = now;
        messengerService.updatePresence(roomId, {
          uid: myUid,
          name: myName,
          photoURL: myPhoto,
          typingThreadId: activeThreadId,
          typingAt: new Date().toISOString(),
        });
      }

      typingClearTimerRef.current = window.setTimeout(() => {
        messengerService.updatePresence(roomId, {
          uid: myUid,
          name: myName,
          photoURL: myPhoto,
          typingThreadId: '',
          typingAt: '',
        });
      }, 3600);
    },
    [roomId, myUid, myName, myPhoto, activeThreadId]
  );

  // Build Conversation Threads: Pinned Ask Sky AI + Room Group + 1-on-1 DMs
  const threads = useMemo(() => {
    const otherMembers = members.filter((m) => m.uid !== myUid);

    const buildStats = (threadId: string) => {
      const threadMsgs = messages.filter((m) => getMessageThreadId(m) === threadId);
      const lastMsg = threadMsgs[threadMsgs.length - 1] || null;
      const unreadMsgs = threadMsgs.filter(
        (m) => !m.isAiResponse && m.senderUid !== myUid && !(m.seenBy || []).includes(myUid)
      );
      const unreadMentions = unreadMsgs.filter((m) =>
        isMessageMentioningUser(m, myUid, myName)
      );
      return {
        threadMsgs,
        lastMsg,
        unreadCount: unreadMsgs.length,
        mentionCount: unreadMentions.length,
      };
    };

    const skyStats = buildStats(askSkyThreadId);
    const roomStats = buildStats(ROOM_THREAD_ID);
    const items = [
      {
        id: askSkyThreadId,
        kind: 'ai' as const,
        title: 'Ask Sky AI',
        subtitle:
          askSkyMode === 'deep'
            ? 'Deep Think · Smart Roommate AI'
            : 'Roommate AI · Fast & Smart',
        photoURL: undefined,
        peerUid: 'ask_sky',
        isOnline: true,
        ...skyStats,
      },
      {
        id: ROOM_THREAD_ID,
        kind: 'group' as const,
        title: `${room?.name || 'Room'} Group`,
        subtitle: `${members.length} roommates`,
        photoURL: undefined,
        peerUid: '',
        isOnline: Object.values(presenceMap).some(
          (p) =>
            p.uid !== myUid &&
            p.lastActiveAt &&
            clockTick - new Date(p.lastActiveAt).getTime() < ONLINE_WINDOW_MS
        ),
        ...roomStats,
      },
      ...otherMembers.map((m) => {
        const dmId = getDmThreadId(myUid, m.uid);
        const stats = buildStats(dmId);
        const p = presenceMap[m.uid];
        const isOnline = Boolean(
          p?.lastActiveAt &&
            clockTick - new Date(p.lastActiveAt).getTime() < ONLINE_WINDOW_MS
        );
        return {
          id: dmId,
          kind: 'dm' as const,
          title: m.name,
          subtitle: isOnline ? 'Online now' : 'Direct chat',
          photoURL: m.photoURL,
          peerUid: m.uid,
          isOnline,
          ...stats,
        };
      }),
    ];

    return items;
  }, [
    members,
    myUid,
    myName,
    messages,
    room?.name,
    presenceMap,
    clockTick,
    askSkyThreadId,
    askSkyMode,
  ]);

  const totalUnreadMentions = useMemo(
    () => threads.reduce((acc, t) => acc + t.mentionCount, 0),
    [threads]
  );

  const filteredThreads = useMemo(() => {
    const q = sidebarSearch.trim().toLowerCase();
    return threads.filter((t) => {
      if (sidebarFilter === 'unread' && t.unreadCount === 0) return false;
      if (sidebarFilter === 'mentions' && t.mentionCount === 0) return false;
      if (q && !t.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [threads, sidebarFilter, sidebarSearch]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) || threads[0],
    [threads, activeThreadId]
  );

  // Typing users inside active thread
  const typingUsersInActiveThread = useMemo(() => {
    return Object.values(presenceMap).filter((p) => {
      if (p.uid === myUid) return false;
      if (p.typingThreadId !== activeThreadId || !p.typingAt) return false;
      return clockTick - new Date(p.typingAt).getTime() < TYPING_WINDOW_MS;
    });
  }, [presenceMap, myUid, activeThreadId, clockTick]);

  // Messages belonging to active thread
  const activeThreadMessages = useMemo(
    () => messages.filter((m) => getMessageThreadId(m) === activeThreadId),
    [messages, activeThreadId]
  );

  // Pinned messages in active thread
  const pinnedMessages = useMemo(
    () => activeThreadMessages.filter((m) => m.isPinned),
    [activeThreadMessages]
  );

  // Filtered messages when search is active
  const visibleMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeThreadMessages;
    return activeThreadMessages.filter(
      (m) =>
        (m.text && m.text.toLowerCase().includes(q)) ||
        (m.pollQuestion && m.pollQuestion.toLowerCase().includes(q)) ||
        (m.fileName && m.fileName.toLowerCase().includes(q)) ||
        m.senderName.toLowerCase().includes(q)
    );
  }, [activeThreadMessages, searchQuery]);

  // Mark messages in the active thread seen automatically
  useEffect(() => {
    if (!roomId || !myUid || activeThreadMessages.length === 0) return;
    messengerService.markMessagesSeen(roomId, activeThreadMessages, myUid, activeThreadId);
  }, [roomId, myUid, activeThreadId, activeThreadMessages]);

  const isNearBottomRef = useRef<boolean>(true);
  const lastSeenThreadMsgRef = useRef<{ threadId: string; lastId: string | null }>({
    threadId: '',
    lastId: null,
  });

  const scrollMessagesToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const el = messagesContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    isNearBottomRef.current = true;
    setShowScrollBottomBtn(false);
  }, []);

  const handleMessagesScroll = useCallback(() => {
    const el = messagesContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    isNearBottomRef.current = distanceFromBottom <= 160;
    setShowScrollBottomBtn(distanceFromBottom > 120);
  }, []);

  // Scroll inside chat box on thread switch
  useEffect(() => {
    if (searchQuery.trim()) return;
    const latestId =
      visibleMessages.length > 0 ? visibleMessages[visibleMessages.length - 1].id : null;
    lastSeenThreadMsgRef.current = { threadId: activeThreadId, lastId: latestId };

    const raf = requestAnimationFrame(() => {
      const el = messagesContainerRef.current;
      if (el) {
        el.scrollTop = el.scrollHeight;
        isNearBottomRef.current = true;
        setShowScrollBottomBtn(false);
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [activeThreadId, mobileScreen]);

  // Auto-scroll chat container cleanly when a new message is sent or a reply arrives (never while merely typing)
  useEffect(() => {
    if (searchQuery.trim()) return;
    const latest =
      visibleMessages.length > 0 ? visibleMessages[visibleMessages.length - 1] : null;
    const latestId = latest?.id ?? null;

    if (lastSeenThreadMsgRef.current.threadId !== activeThreadId) {
      lastSeenThreadMsgRef.current = { threadId: activeThreadId, lastId: latestId };
      return;
    }

    if (latestId && latestId !== lastSeenThreadMsgRef.current.lastId) {
      lastSeenThreadMsgRef.current.lastId = latestId;
      const raf = requestAnimationFrame(() => {
        scrollMessagesToBottom('smooth');
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [visibleMessages, activeThreadId, searchQuery, scrollMessagesToBottom]);

  // Keep Ask Sky streaming reply visible as tokens arrive
  useEffect(() => {
    if (!askSkyStreaming?.active || searchQuery.trim()) return;
    if (askSkyStreaming.threadId !== activeThreadId) return;
    const el = messagesContainerRef.current;
    if (!el) return;
    if (isNearBottomRef.current || !askSkyStreaming.partialText) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'auto' });
      isNearBottomRef.current = true;
      setShowScrollBottomBtn(false);
    }
  }, [
    askSkyStreaming?.active,
    askSkyStreaming?.threadId,
    askSkyStreaming?.partialText,
    activeThreadId,
    searchQuery,
  ]);

  // WhatsApp-style auto-expanding composer height up to ~5-6 lines
  useEffect(() => {
    const el = textInputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const maxHeight = 136;
    const nextHeight = Math.min(el.scrollHeight, maxHeight);
    el.style.height = `${Math.max(24, nextHeight)}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, [textInput, editingMsg, activeThreadId]);

  // Close attachment menu when clicking outside
  useEffect(() => {
    if (!isAttachMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (attachMenuRef.current && !attachMenuRef.current.contains(e.target as Node)) {
        setIsAttachMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isAttachMenuOpen]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (stagedAttachment?.previewUrl) {
        URL.revokeObjectURL(stagedAttachment.previewUrl);
      }
      if (typingClearTimerRef.current) {
        window.clearTimeout(typingClearTimerRef.current);
      }
      if (chatSwipeRafRef.current !== null) {
        cancelAnimationFrame(chatSwipeRafRef.current);
      }
      askSkyAbortRef.current?.abort();
      stopRecorderStreams();
    };
  }, []);

  const stopRecorderStreams = () => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (analyserIntervalRef.current) {
      window.clearInterval(analyserIntervalRef.current);
      analyserIntervalRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  };

  // Group messages with date separators
  const messageRows = useMemo(() => {
    const rows: Array<
      | { kind: 'date'; id: string; label: string }
      | { kind: 'msg'; msg: RoomMessage; showSenderHeader: boolean }
    > = [];

    let lastDateKey = '';
    let lastSenderUid = '';
    let lastTimestamp = 0;

    visibleMessages.forEach((msg) => {
      const dateObj = new Date(msg.createdAt);
      const dateKey = dateObj.toDateString();
      if (dateKey !== lastDateKey) {
        rows.push({
          kind: 'date',
          id: `date_${dateKey}`,
          label: formatDateLabel(msg.createdAt),
        });
        lastDateKey = dateKey;
        lastSenderUid = '';
      }

      const timeMs = dateObj.getTime();
      const senderIdentityKey = msg.isAiResponse ? '__ask_sky__' : msg.senderUid;
      const showSenderHeader =
        senderIdentityKey !== lastSenderUid || timeMs - lastTimestamp > 4 * 60 * 1000;

      rows.push({ kind: 'msg', msg, showSenderHeader });
      lastSenderUid = senderIdentityKey;
      lastTimestamp = timeMs;
    });

    return rows;
  }, [visibleMessages]);

  // Mention candidates matching active @query (including @sky AI!)
  const mentionSuggestions = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    const list: Array<{ uid: string; label: string; handle: string; photoURL?: string }> = [];
    if ('sky'.includes(q) || 'ask sky'.includes(q) || q === '') {
      list.push({ uid: 'ask_sky', label: 'Ask Sky AI Assistant', handle: 'sky' });
    }
    if (activeThreadId === ROOM_THREAD_ID && ('all'.includes(q) || q === '')) {
      list.push({ uid: 'all', label: 'All Roommates', handle: 'All' });
    }
    members
      .filter((m) => m.uid !== myUid)
      .forEach((m) => {
        const handle = m.name.trim().split(/\s+/)[0] || m.name;
        if (
          m.name.toLowerCase().includes(q) ||
          handle.toLowerCase().includes(q)
        ) {
          list.push({
            uid: m.uid,
            label: m.name,
            handle,
            photoURL: m.photoURL,
          });
        }
      });
    return list.slice(0, 6);
  }, [mentionQuery, members, myUid, activeThreadId]);

  const handleTextChange = (val: string) => {
    setTextInput(val);
    notifyTyping(val.trim().length > 0);

    const match = val.match(/(?:^|\s)@([A-Za-z0-9_.\-]*)$/);
    if (match) {
      setMentionQuery(match[1]);
    } else {
      setMentionQuery(null);
    }
  };

  const handleSelectMention = (candidate: {
    uid: string;
    label: string;
    handle: string;
  }) => {
    triggerHaptic('selection');
    const replaced = textInput.replace(
      /(?:^|\s)@([A-Za-z0-9_.\-]*)$/,
      (full) => `${full.startsWith(' ') ? ' ' : ''}@${candidate.handle} `
    );
    setTextInput(replaced);
    setMentionQuery(null);
    setPendingMentions((prev) =>
      prev.includes(candidate.uid) ? prev : [...prev, candidate.uid]
    );
    setTimeout(() => textInputRef.current?.focus({ preventScroll: true }), 20);
  };

  const extractFinalMentions = (txt: string): string[] => {
    const found = new Set(pendingMentions);
    const lower = txt.toLowerCase();
    if (lower.includes('@all') || lower.includes('@everyone')) {
      found.add('all');
    }
    members.forEach((m) => {
      const handle = (m.name.trim().split(/\s+/)[0] || '').toLowerCase();
      if (handle && lower.includes(`@${handle}`)) {
        found.add(m.uid);
      }
    });
    return Array.from(found);
  };

  // Switch active thread
  const handleSelectThread = (threadId: string) => {
    triggerHaptic('selection');
    setActiveThreadId(threadId);
    setMobileScreen('chat');
    setActiveActionMsgId(null);
    setSearchQuery('');
    setIsSearchOpen(false);
    setIsPinnedExpanded(false);
    setEditingMsg(null);
    setReplyTo(null);
  };

  // Jump to & flash a specific message inside the chat list without moving the outer page
  const scrollToMessage = (msgId: string) => {
    const el = messageRefs.current[msgId];
    const container = messagesContainerRef.current;
    if (el && container) {
      const containerRect = container.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      const targetTop =
        container.scrollTop +
        (elRect.top - containerRect.top) -
        container.clientHeight / 2 +
        elRect.height / 2;
      container.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
      setHighlightedMsgId(msgId);
      window.setTimeout(() => {
        setHighlightedMsgId((prev) => (prev === msgId ? null : prev));
      }, 1800);
    }
  };

  // Stage HD image or file
  const handleStageFile = (file: File, forceKind?: 'image' | 'file') => {
    if (file.size > MAX_FILE_SIZE_BYTES) {
      onNotifyError(`File exceeds 25 MB limit (${formatBytes(file.size)}).`);
      return;
    }

    const isImage =
      forceKind === 'image' ||
      (forceKind !== 'file' && file.type.startsWith('image/'));

    if (stagedAttachment?.previewUrl) {
      URL.revokeObjectURL(stagedAttachment.previewUrl);
    }

    setStagedAttachment({
      kind: isImage ? 'image' : 'file',
      file,
      previewUrl: isImage ? URL.createObjectURL(file) : undefined,
    });
    setIsAttachMenuOpen(false);
    setTimeout(() => textInputRef.current?.focus({ preventScroll: true }), 60);
  };

  const clearStagedAttachment = () => {
    if (stagedAttachment?.previewUrl) {
      URL.revokeObjectURL(stagedAttachment.previewUrl);
    }
    setStagedAttachment(null);
  };

  // Send Text / Edit / Staged Attachment
  const handleSend = async () => {
    if (!roomId || !myUid || uploadState.active) return;

    notifyTyping(false);

    // Handle Edit Mode
    if (editingMsg) {
      const trimmed = textInput.trim();
      if (!trimmed) return;
      triggerHaptic('medium');
      const target = editingMsg;
      const finalMentions = extractFinalMentions(trimmed);
      setEditingMsg(null);
      setTextInput('');
      setPendingMentions([]);
      setMentionQuery(null);
      try {
        await messengerService.editTextMessage(
          roomId,
          target.id,
          trimmed,
          finalMentions
        );
        onNotifySuccess('Message updated');
      } catch (err: any) {
        onNotifyError(err?.message || 'Failed to update message');
      }
      return;
    }

    const currentReply = replyTo || undefined;

    if (stagedAttachment) {
      const { kind, file } = stagedAttachment;
      const caption = textInput.trim();
      const finalMentions = extractFinalMentions(caption);
      const isDedicatedAskSky = isAskSkyThreadId(activeThreadId);
      const hasSkyMention = /(?:^|\s)@sky\b/i.test(caption);
      const shouldScanWithSky =
        kind === 'image' && (isDedicatedAskSky || askSkyInlineEnabled || hasSkyMention);
      const targetThreadSnapshot = activeThreadId;

      clearStagedAttachment();
      setTextInput('');
      setReplyTo(null);
      setPendingMentions([]);
      setMentionQuery(null);
      setAskSkyInlineEnabled(false);
      triggerHaptic('medium');

      setUploadState({
        active: true,
        stage: kind === 'image' ? 'Uploading HD photo...' : 'Uploading file...',
        percent: 10,
      });

      let sentAttachId: string | undefined;
      let compressedForSky: string | null = null;
      try {
        if (kind === 'image') {
          if (shouldScanWithSky) {
            compressedForSky = await compressImageFile(file, 1280, 1280, 0.82).catch(() => null);
          }
          sentAttachId = await messengerService.sendImageMessage(
            roomId,
            {
              threadId: targetThreadSnapshot,
              senderUid: myUid,
              senderName: myName,
              senderPhotoURL: myPhoto,
              file,
              caption,
              mentions: finalMentions,
              replyTo: currentReply,
            },
            (stage, percent) => setUploadState({ active: true, stage, percent })
          );
        } else {
          sentAttachId = await messengerService.sendFileMessage(
            roomId,
            {
              threadId: targetThreadSnapshot,
              senderUid: myUid,
              senderName: myName,
              senderPhotoURL: myPhoto,
              file,
              caption,
              mentions: finalMentions,
              replyTo: currentReply,
            },
            (stage, percent) => setUploadState({ active: true, stage, percent })
          );
        }
      } catch (err: any) {
        onNotifyError(err?.message || 'Failed to upload attachment');
      } finally {
        setUploadState({ active: false, stage: '', percent: 0 });
      }

      if (shouldScanWithSky && compressedForSky && sentAttachId) {
        await runAskSkyPrompt({
          rawPrompt:
            caption.replace(/(?:^|\s)@sky\b/gi, '').trim() ||
            'Scan this bill receipt or UPI screenshot and prepare an expense entry to split equally.',
          displayLabel: 'Scanning bill / UPI screenshot...',
          targetThreadId: targetThreadSnapshot,
          imageData: dataUrlToImageData(compressedForSky),
          skipCache: true,
          replyTarget: {
            messageId: sentAttachId,
            senderUid: myUid,
            senderName: myName,
            mediaType: 'image',
            previewText: caption || 'Bill / Receipt photo',
          },
        });
      }
      return;
    }

    const trimmed = textInput.trim();
    if (!trimmed) return;

    const isDedicatedAskSky = isAskSkyThreadId(activeThreadId);
    const hasSkyMention = /(?:^|\s)@sky\b/i.test(trimmed);
    const shouldAskSky = isDedicatedAskSky || askSkyInlineEnabled || hasSkyMention;

    const finalMentions = extractFinalMentions(trimmed);
    triggerHaptic('light');
    setTextInput('');
    setReplyTo(null);
    setPendingMentions([]);
    setMentionQuery(null);
    setAskSkyInlineEnabled(false);

    let userMessageId: string | undefined;
    try {
      userMessageId = await messengerService.sendTextMessage(roomId, {
        threadId: activeThreadId,
        senderUid: myUid,
        senderName: myName,
        senderPhotoURL: myPhoto,
        text: trimmed,
        mentions: finalMentions,
        replyTo: currentReply,
      });
      requestAnimationFrame(() => scrollMessagesToBottom('smooth'));
    } catch (err: any) {
      setTextInput(trimmed);
      onNotifyError(err?.message || 'Failed to send message');
      return;
    }

    if (shouldAskSky) {
      await runAskSkyPrompt({
        rawPrompt: trimmed.replace(/(?:^|\s)@sky\b/gi, '').trim() || trimmed,
        targetThreadId: activeThreadId,
        replyTarget: {
          messageId: userMessageId,
          senderUid: myUid,
          senderName: myName,
          mediaType: 'text',
          previewText: trimmed,
        },
        replyToPreview: currentReply
          ? `${currentReply.senderName}: ${currentReply.previewText}`
          : undefined,
      });
    }
  };

  const postAskSkyTextOrVoice = async (opts: {
    targetThreadId: string;
    text: string;
    spokenText?: string;
    wantVoice: boolean;
    replyTo?: MessageReplyTo;
    aiMode: AskSkyMode;
    aiLatencyMs: number;
    aiSenderName: string;
    aiLinks?: AiMessageLink[];
    aiActions?: AskSkyProposedAction[];
    signal?: AbortSignal;
  }) => {
    if (!roomId || !myUid) return;

    if (opts.wantVoice) {
      try {
        const synth = await synthesizeAskSkyVoice({
          text: opts.spokenText || opts.text,
          signal: opts.signal,
        });
        await messengerService.sendVoiceMessage(roomId, {
          threadId: opts.targetThreadId,
          senderUid: myUid,
          senderName: 'Ask Sky',
          audioBlob: synth.blob,
          durationSec: synth.durationSec,
          waveform: synth.waveform,
          text: opts.text,
          replyTo: opts.replyTo,
          isAiResponse: true,
          aiMode: opts.aiMode,
          aiLatencyMs: opts.aiLatencyMs,
          aiAskedByName: myName,
          aiSenderName: `${opts.aiSenderName} 🎙️`,
          aiLinks: opts.aiLinks,
          aiActions: opts.aiActions,
        });
        try {
          const playUrl = URL.createObjectURL(synth.blob);
          const audioEl = new Audio(playUrl);
          audioEl.onended = () => URL.revokeObjectURL(playUrl);
          audioEl.onerror = () => URL.revokeObjectURL(playUrl);
          audioEl.play().catch(() => URL.revokeObjectURL(playUrl));
        } catch {
          // Ignore browser autoplay block
        }
        return;
      } catch (ttsErr) {
        console.warn('Ask Sky TTS fallback to text:', ttsErr);
      }
    }

    await messengerService.sendTextMessage(roomId, {
      threadId: opts.targetThreadId,
      senderUid: myUid,
      senderName: 'Ask Sky',
      text: opts.text,
      replyTo: opts.replyTo,
      isAiResponse: true,
      aiMode: opts.aiMode,
      aiLatencyMs: opts.aiLatencyMs,
      aiAskedByName: myName,
      aiSenderName: opts.aiSenderName,
      aiLinks: opts.aiLinks,
      aiActions: opts.aiActions,
    });
  };

  const handleConvertAiTextToVoice = async (msg: RoomMessage) => {
    if (!roomId || !myUid || !msg.text || synthesizingMsgId) return;
    triggerHaptic('selection');
    setSynthesizingMsgId(msg.id);
    try {
      const synth = await synthesizeAskSkyVoice({ text: msg.text });
      await messengerService.sendVoiceMessage(roomId, {
        threadId: getMessageThreadId(msg),
        senderUid: myUid,
        senderName: 'Ask Sky',
        audioBlob: synth.blob,
        durationSec: synth.durationSec,
        waveform: synth.waveform,
        text: msg.text,
        replyTo: {
          messageId: msg.id,
          senderUid: msg.senderUid,
          senderName: msg.aiSenderName || 'Ask Sky',
          mediaType: 'text',
          previewText: msg.text.slice(0, 90),
        },
        isAiResponse: true,
        aiMode: msg.aiMode || 'fast',
        aiLatencyMs: synth.latencyMs,
        aiAskedByName: myName,
        aiSenderName: 'Ask Sky 🎙️ Voice',
        aiLinks: msg.aiLinks,
      });
      triggerHaptic('success');
      onNotifySuccess('Ask Sky Voice message sent!');
    } catch (err: any) {
      onNotifyError(err?.message || 'Could not generate AI voice message.');
    } finally {
      setSynthesizingMsgId(null);
    }
  };

  // Run Ask Sky Streaming AI Reply (supports text + voice messages + bill images + action cards)
  const runAskSkyPrompt = async (opts: {
    rawPrompt: string;
    targetThreadId: string;
    replyTarget?: MessageReplyTo;
    replyToPreview?: string;
    alsoSendUserPrompt?: boolean;
    skipCache?: boolean;
    audioData?: AskSkyAudioData;
    imageData?: AskSkyImageData;
    displayLabel?: string;
  }) => {
    if (!roomId || !myUid) return;
    const cleanPrompt = opts.rawPrompt.trim();
    if (!cleanPrompt && !opts.audioData && !opts.imageData) return;

    const wantsVoice = askSkyVoiceReply || detectVoiceReplyRequest(cleanPrompt);

    let replyToRef = opts.replyTarget;
    if (opts.alsoSendUserPrompt && cleanPrompt) {
      try {
        const msgId = await messengerService.sendTextMessage(roomId, {
          threadId: opts.targetThreadId,
          senderUid: myUid,
          senderName: myName,
          senderPhotoURL: myPhoto,
          text: cleanPrompt,
        });
        replyToRef = {
          messageId: msgId,
          senderUid: myUid,
          senderName: myName,
          mediaType: 'text',
          previewText: cleanPrompt,
        };
      } catch (err: any) {
        onNotifyError(err?.message || 'Could not send prompt');
        return;
      }
    }

    askSkyAbortRef.current?.abort();
    const controller = new AbortController();
    askSkyAbortRef.current = controller;

    const chosenMode = askSkyMode;
    setAskSkyNotice(null);
    setAskSkyStreaming({
      active: true,
      threadId: opts.targetThreadId,
      mode: chosenMode,
      partialText: '',
      promptLabel: opts.displayLabel || cleanPrompt,
    });

    try {
      let resolvedAudioData = opts.audioData;
      // If user replied to an existing voice message with @sky / Ask Sky, load that audio for Sky to listen
      if (!resolvedAudioData && replyToRef?.mediaType === 'voice') {
        const targetVoiceMsg = messages.find((m) => m.id === replyToRef?.messageId);
        if (!targetVoiceMsg) {
          throw new Error('Could not find that voice message in this chat.');
        }
        const mediaUrl = await messengerService.loadMessageMediaUrl(roomId, targetVoiceMsg);
        if (!mediaUrl) {
          throw new Error('Voice note audio is unavailable or could not be loaded.');
        }
        resolvedAudioData = await urlToAudioData(
          mediaUrl,
          targetVoiceMsg.fileMimeType || 'audio/webm'
        );
      }

      const monthKey = new Date().toISOString().slice(0, 7);
      const myJobMonth = attendanceRecords.filter(
        (r) => r.memberUid === myUid && r.date.startsWith(monthKey)
      );
      const presentDays = myJobMonth.filter((r) => r.status === 'P').length;
      const totalJobSalaryPaise = myJobMonth.reduce((acc, r) => acc + (r.totalSalaryPaise || 0), 0);
      const totalOtHours = myJobMonth.reduce((acc, r) => acc + (r.otHours || 0), 0);
      const jobSummary =
        myJobMonth.length > 0
          ? `${myName} (${monthKey}): ${presentDays} Present, ${totalOtHours}h OT, Earned ${formatINR(totalJobSalaryPaise)}`
          : undefined;

      const myMessMonth = messAttendanceRecords.filter(
        (r) => r.memberUid === myUid && r.date.startsWith(monthKey)
      );
      const messP = myMessMonth.filter((r) => r.status === 'P').length;
      const messA = myMessMonth.filter((r) => r.status === 'A').length;
      const messF = myMessMonth.filter((r) => r.status === 'FAST').length;
      const messSummary =
        myMessMonth.length > 0
          ? `${myName} (${monthKey}): ${messP} Meals, ${messA} Band, ${messF} Fast`
          : undefined;

      const personalDuesSummary = personalDues
        .filter((d) => d.status !== 'settled' && d.remainingPaise > 0)
        .slice(0, 6)
        .map((d) => `${d.borrowerName}->${d.lenderName} ${formatINR(d.remainingPaise)} (${d.reason})`);

      const insights = computeRoomSpendInsights(
        expenses,
        budgetSettings.monthlyBudgetINR,
        budgetSettings.alertThresholdPercent
      );

      const roomCtx = buildLiveRoomContext({
        roomName: room?.name,
        memberNames: members.map((m) => m.name),
        totalExpensePaise: financialSummary.totalExpensePaise,
        memberBalances: financialSummary.memberBalances,
        debtRelations: financialSummary.debtRelations,
        expenses,
        jobSummary,
        messSummary,
        personalDuesSummary,
        insightsSummary: insights.insightsSummaryText,
        memorySummary: skyMemorySummary,
        personalSummary: personalWalletSummary,
      });

      const threadHistory = messages.filter(
        (m) => getMessageThreadId(m) === opts.targetThreadId
      );

      // Batch streaming token UI updates on animation frames for silky 60/120fps on all mobile devices
      let pendingStreamText = '';
      let streamRafId: number | null = null;
      const flushDeltaUi = () => {
        streamRafId = null;
        const latest = pendingStreamText;
        setAskSkyStreaming((prev) =>
          prev ? { ...prev, partialText: latest } : null
        );
      };

      const res = await streamAskSky({
        prompt: cleanPrompt,
        mode: chosenMode,
        skipCache: Boolean(opts.skipCache),
        threadTitle: activeThread?.title || 'Room Chat',
        userName: myName,
        replyToPreview: opts.replyToPreview,
        audioData: resolvedAudioData,
        imageData: opts.imageData,
        recentMessages: threadHistory,
        roomContext: roomCtx,
        signal: controller.signal,
        onDelta: (accumulated) => {
          pendingStreamText = accumulated;
          if (streamRafId === null) {
            streamRafId = window.requestAnimationFrame(flushDeltaUi);
          }
        },
      });

      if (streamRafId !== null) {
        window.cancelAnimationFrame(streamRafId);
        streamRafId = null;
      }

      const inferredLinks = inferAppLinksForPrompt(cleanPrompt, res.fullText);

      await postAskSkyTextOrVoice({
        targetThreadId: opts.targetThreadId,
        text: res.fullText,
        wantVoice: wantsVoice,
        replyTo: replyToRef,
        aiMode: res.mode,
        aiLatencyMs: res.latencyMs,
        aiSenderName: 'Ask Sky',
        aiLinks: inferredLinks,
        aiActions: res.actions,
        signal: controller.signal,
      });
      setAskSkyNotice(null);
      triggerHaptic('success');
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        const message = err?.message || 'Ask Sky could not respond right now.';
        setAskSkyNotice({
          threadId: opts.targetThreadId,
          message,
          isPreviewGate: err?.code === 'NATIVE_PREVIEW_GATE',
        });
        onNotifyError(message);
      }
    } finally {
      setAskSkyStreaming(null);
    }
  };

  const handleCopyAiResponse = async (msg: RoomMessage) => {
    if (!msg.text) return;
    try {
      await navigator.clipboard.writeText(msg.text);
      triggerHaptic('light');
      setCopiedMsgId(msg.id);
      window.setTimeout(() => {
        setCopiedMsgId((prev) => (prev === msg.id ? null : prev));
      }, 1800);
    } catch {
      onNotifyError('Could not copy response.');
    }
  };

  const handleRegenerateAiMessage = async (msg: RoomMessage) => {
    if (!roomId || !myUid || askSkyStreaming?.active) return;
    const threadId = getMessageThreadId(msg);
    const threadMsgs = messages.filter((m) => getMessageThreadId(m) === threadId);
    const currentIdx = threadMsgs.findIndex((m) => m.id === msg.id);
    let sourceUserMsg: RoomMessage | undefined;
    if (msg.replyTo?.messageId) {
      sourceUserMsg = threadMsgs.find((m) => m.id === msg.replyTo?.messageId && !m.isAiResponse);
    }
    if (!sourceUserMsg && currentIdx > 0) {
      for (let i = currentIdx - 1; i >= 0; i--) {
        if (!threadMsgs[i].isAiResponse && threadMsgs[i].text) {
          sourceUserMsg = threadMsgs[i];
          break;
        }
      }
    }
    const promptText =
      sourceUserMsg?.text ||
      msg.replyTo?.previewText ||
      'Give a fresh concise summary of our current room ledger.';

    triggerHaptic('selection');
    await runAskSkyPrompt({
      rawPrompt: promptText,
      targetThreadId: threadId,
      replyTarget: sourceUserMsg
        ? {
            messageId: sourceUserMsg.id,
            senderUid: sourceUserMsg.senderUid,
            senderName: sourceUserMsg.senderName,
            mediaType: sourceUserMsg.mediaType,
            previewText: promptText.slice(0, 100),
          }
        : msg.replyTo,
      alsoSendUserPrompt: false,
      skipCache: true,
      displayLabel: 'Regenerating fresh AI answer...',
    });
  };

  const handleClearAiHistory = async () => {
    if (!roomId || clearingAiBusy) return;
    setClearingAiBusy(true);
    triggerHaptic('medium');
    try {
      const removed = await messengerService.clearThreadMessages(roomId, askSkyThreadId);
      setClearingAiConfirm(false);
      onNotifySuccess(
        removed > 0 ? `Cleared ${removed} ROOMKHATA AI messages.` : 'AI chat is already empty.'
      );
    } catch (err: any) {
      onNotifyError(err?.message || 'Could not clear AI history.');
    } finally {
      setClearingAiBusy(false);
    }
  };

  // Trigger Ask Sky text reply for any existing voice message in a thread
  const handleAskSkyForVoiceMessage = async (msg: RoomMessage) => {
    if (!roomId || !myUid || askSkyStreaming?.active) return;
    setActiveActionMsgId(null);
    triggerHaptic('selection');
    const threadId = getMessageThreadId(msg);
    await runAskSkyPrompt({
      rawPrompt: `Listen to this voice message from ${msg.senderName} and reply helpfully in text.`,
      displayLabel: `Listening to ${msg.senderName}'s voice note...`,
      targetThreadId: threadId,
      replyTarget: {
        messageId: msg.id,
        senderUid: msg.senderUid,
        senderName: msg.senderName,
        mediaType: 'voice',
        previewText: `Voice message (${formatDuration(msg.durationSec || 0)})`,
      },
    });
  };

  // Start Recording Voice Message
  const startVoiceRecording = async () => {
    if (isRecording || uploadState.active) return;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      onNotifyError('Voice recording is not supported on this browser.');
      return;
    }

    triggerHaptic('medium');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const mimeType = getSupportedAudioMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      capturedWaveRef.current = [];
      shouldSendRecordingRef.current = false;
      recordStartedAtRef.current = Date.now();
      setRecordSeconds(0);
      setIsRecording(true);

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtx) {
          const audioCtx = new AudioCtx();
          audioCtxRef.current = audioCtx;
          const source = audioCtx.createMediaStreamSource(stream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 64;
          source.connect(analyser);
          const freqData = new Uint8Array(analyser.frequencyBinCount);

          analyserIntervalRef.current = window.setInterval(() => {
            analyser.getByteFrequencyData(freqData);
            let sum = 0;
            for (let i = 0; i < freqData.length; i++) sum += freqData[i];
            const avg = sum / (freqData.length * 255);
            const normalized = Math.max(0.18, Math.min(1, avg * 2.2));
            capturedWaveRef.current.push(Number(normalized.toFixed(2)));
            setLiveWaveBars((prev) => [...prev.slice(1), normalized]);
          }, 110);
        }
      } catch {
        analyserIntervalRef.current = window.setInterval(() => {
          const val = 0.25 + Math.random() * 0.6;
          capturedWaveRef.current.push(Number(val.toFixed(2)));
          setLiveWaveBars((prev) => [...prev.slice(1), val]);
        }, 120);
      }

      recordTimerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - recordStartedAtRef.current) / 1000);
        setRecordSeconds(elapsed);
      }, 250);

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        const shouldSend = shouldSendRecordingRef.current;
        const elapsedSec = Math.max(
          1,
          Math.round((Date.now() - recordStartedAtRef.current) / 1000)
        );
        const rawSamples = capturedWaveRef.current;
        stopRecorderStreams();
        setIsRecording(false);
        setRecordSeconds(0);

        if (!shouldSend || audioChunksRef.current.length === 0 || !roomId || !myUid) {
          return;
        }

        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        const audioBlob = new Blob(audioChunksRef.current, { type: finalMime });
        if (audioBlob.size < 200) {
          onNotifyError('Voice note was too short.');
          return;
        }

        const targetBars = 24;
        const waveform: number[] = [];
        for (let i = 0; i < targetBars; i++) {
          const idx = Math.floor((i / targetBars) * Math.max(1, rawSamples.length));
          waveform.push(rawSamples[idx] || 0.32);
        }

        const currentReply = replyTo || undefined;
        const targetThreadSnapshot = activeThreadId;
        const shouldAskSkyVoice =
          isAskSkyThreadId(targetThreadSnapshot) || askSkyInlineRef.current;

        setReplyTo(null);
        if (askSkyInlineRef.current) {
          setAskSkyInlineEnabled(false);
        }
        setUploadState({ active: true, stage: 'Sending voice note...', percent: 25 });

        let sentVoiceMsgId: string | undefined;
        try {
          sentVoiceMsgId = await messengerService.sendVoiceMessage(
            roomId,
            {
              threadId: targetThreadSnapshot,
              senderUid: myUid,
              senderName: myName,
              senderPhotoURL: myPhoto,
              audioBlob,
              durationSec: elapsedSec,
              waveform,
              replyTo: currentReply,
            },
            (stage, percent) => setUploadState({ active: true, stage, percent })
          );
        } catch (err: any) {
          onNotifyError(err?.message || 'Failed to send voice note');
          return;
        } finally {
          setUploadState({ active: false, stage: '', percent: 0 });
        }

        if (shouldAskSkyVoice && sentVoiceMsgId) {
          try {
            const audioData = await blobToAudioData(audioBlob);
            await runAskSkyPrompt({
              rawPrompt: currentReply
                ? `Listen to this voice message (replying to "${currentReply.previewText}") and respond helpfully in text.`
                : 'Listen to this voice message and respond helpfully in text.',
              displayLabel: `Listening to voice note (${formatDuration(elapsedSec)})...`,
              targetThreadId: targetThreadSnapshot,
              audioData,
              replyTarget: {
                messageId: sentVoiceMsgId,
                senderUid: myUid,
                senderName: myName,
                mediaType: 'voice',
                previewText: `Voice message (${formatDuration(elapsedSec)})`,
              },
              replyToPreview: currentReply
                ? `${currentReply.senderName}: ${currentReply.previewText}`
                : undefined,
            });
          } catch (voiceAiErr: any) {
            onNotifyError(voiceAiErr?.message || 'Ask Sky could not process this voice note.');
          }
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(200);
    } catch (err: any) {
      stopRecorderStreams();
      setIsRecording(false);
      onNotifyError(
        err?.name === 'NotAllowedError'
          ? 'Microphone permission denied. Please allow mic access.'
          : 'Could not start voice recorder.'
      );
    }
  };

  const stopAndSendVoice = () => {
    if (!mediaRecorderRef.current || !isRecording) return;
    triggerHaptic('medium');
    shouldSendRecordingRef.current = true;
    if (mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const cancelVoiceRecording = () => {
    if (!mediaRecorderRef.current || !isRecording) return;
    triggerHaptic('light');
    shouldSendRecordingRef.current = false;
    if (mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      stopRecorderStreams();
      setIsRecording(false);
    }
  };

  // HD Photo Lightbox
  const handleOpenHdLightbox = async (msg: RoomMessage) => {
    if (!roomId) return;
    triggerHaptic('light');
    setLightboxMsg(msg);
    setLightboxHdUrl(msg.thumbnailUrl || msg.mediaUrl || '');
    setLightboxLoadingPct(msg.hasChunks ? 10 : 100);

    if (msg.hasChunks) {
      try {
        const fullUrl = await messengerService.loadMessageMediaUrl(
          roomId,
          msg,
          (pct) => setLightboxLoadingPct(pct)
        );
        if (fullUrl) setLightboxHdUrl(fullUrl);
        setLightboxLoadingPct(100);
      } catch (err: any) {
        onNotifyError(err?.message || 'Could not load full HD photo');
      }
    }
  };

  // Download HD Photo or File attachment
  const handleDownloadAttachment = async (msg: RoomMessage) => {
    if (!roomId) return;
    triggerHaptic('medium');
    setIsDownloadingId(msg.id);
    try {
      const url = await messengerService.loadMessageMediaUrl(roomId, msg);
      if (!url) {
        onNotifyError('Media file could not be loaded.');
        return;
      }
      const a = document.createElement('a');
      a.href = url;
      a.download =
        msg.fileName ||
        (msg.mediaType === 'image'
          ? `room-khata-hd-${msg.id.slice(0, 6)}.jpg`
          : `room-khata-file-${msg.id.slice(0, 6)}`);
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      onNotifySuccess('Download started!');
    } catch (err: any) {
      onNotifyError(err?.message || 'Download failed');
    } finally {
      setIsDownloadingId(null);
    }
  };

  const handleToggleReaction = async (msgId: string, emoji: string) => {
    if (!roomId || !myUid) return;
    triggerHaptic('selection');
    setActiveActionMsgId(null);
    try {
      await messengerService.toggleReaction(roomId, msgId, {
        uid: myUid,
        userName: myName,
        emoji,
        createdAt: new Date().toISOString(),
      });
    } catch (err: any) {
      onNotifyError(err?.message || 'Failed to add reaction');
    }
  };

  const handleVotePoll = async (msgId: string, optionId: string) => {
    if (!roomId || !myUid) return;
    triggerHaptic('selection');
    try {
      await messengerService.votePollOption(roomId, msgId, optionId, myUid);
    } catch (err: any) {
      onNotifyError(err?.message || 'Could not record vote');
    }
  };

  const handleTogglePin = async (msg: RoomMessage) => {
    if (!roomId) return;
    triggerHaptic('medium');
    setActiveActionMsgId(null);
    try {
      await messengerService.togglePinMessage(
        roomId,
        msg.id,
        !msg.isPinned,
        myName
      );
      onNotifySuccess(msg.isPinned ? 'Unpinned message' : 'Pinned to chat header');
    } catch (err: any) {
      onNotifyError(err?.message || 'Failed to update pin');
    }
  };

  const handleStartEdit = (msg: RoomMessage) => {
    triggerHaptic('light');
    setActiveActionMsgId(null);
    setReplyTo(null);
    setEditingMsg(msg);
    setTextInput(msg.text || '');
    setTimeout(() => textInputRef.current?.focus({ preventScroll: true }), 50);
  };

  const handleCopyText = async (msg: RoomMessage) => {
    setActiveActionMsgId(null);
    const content = msg.text || msg.pollQuestion || msg.fileName || '';
    if (!content) return;
    try {
      await navigator.clipboard.writeText(content);
      triggerHaptic('light');
      onNotifySuccess('Copied to clipboard');
    } catch {
      onNotifyError('Could not copy text');
    }
  };

  const handleDeleteMessage = async (msg: RoomMessage) => {
    if (!roomId) return;
    triggerHaptic('medium');
    setActiveActionMsgId(null);
    try {
      await messengerService.deleteMessage(roomId, msg.id);
      onNotifySuccess('Message deleted');
    } catch (err: any) {
      onNotifyError(err?.message || 'Could not delete message');
    }
  };

  const handleReplyClick = (msg: RoomMessage) => {
    triggerHaptic('light');
    setActiveActionMsgId(null);
    setEditingMsg(null);
    setReplyTo({
      messageId: msg.id,
      senderUid: msg.senderUid,
      senderName: msg.senderName,
      mediaType: msg.mediaType,
      previewText: getPreviewText(msg),
    });
    setTimeout(() => textInputRef.current?.focus({ preventScroll: true }), 60);
  };

  const handleCreatePoll = async (data: {
    question: string;
    options: string[];
    allowMultiple: boolean;
  }) => {
    if (!roomId || !myUid) return;
    triggerHaptic('medium');
    await messengerService.sendPollMessage(roomId, {
      threadId: activeThreadId,
      senderUid: myUid,
      senderName: myName,
      senderPhotoURL: myPhoto,
      question: data.question,
      options: data.options,
      allowMultiple: data.allowMultiple,
    });
    onNotifySuccess('Poll launched!');
  };

  const handleComposerPaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          handleStageFile(file, 'image');
          break;
        }
      }
    }
  };

  const handleDropFile = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      handleStageFile(file);
    }
  };

  // Typing subtitle for active chat header
  const activeSubtitle = useMemo(() => {
    if (askSkyStreaming?.active && askSkyStreaming.threadId === activeThreadId) {
      return askSkyStreaming.mode === 'deep'
        ? 'Ask Sky is deep-thinking...'
        : 'Ask Sky is replying fast...';
    }
    if (typingUsersInActiveThread.length > 0) {
      const names = typingUsersInActiveThread.map((p) => p.name.split(' ')[0]);
      return names.length === 1 ? `${names[0]} is typing...` : `${names.join(', ')} are typing...`;
    }
    if (activeThread?.kind === 'ai') {
      return askSkyMode === 'deep'
        ? 'Room & Ledger AI · Deep Think Active'
        : 'Room & Ledger AI · Fast Reply Active';
    }
    if (activeThread?.kind === 'group') {
      return `${members.length} Roommates · HD Chat, @sky AI & Polls`;
    }
    return activeThread?.isOnline ? 'Online now · Drag left to reply' : 'Direct message · Drag left to reply';
  }, [typingUsersInActiveThread, activeThread, members.length, askSkyStreaming, activeThreadId, askSkyMode]);

  // 144Hz Mobile Edge Drag-Back Slide Handler (chat -> list)
  const applyChatPaneTransform = (dx: number, immediate: boolean) => {
    const el = chatPaneRef.current;
    if (!el) return;
    if (immediate) {
      el.style.transition = 'none';
      el.style.transform = `translate3d(${dx}px, 0, 0)`;
    } else {
      el.style.transition = 'transform 220ms cubic-bezier(0.18, 1, 0.32, 1)';
      el.style.transform = 'translate3d(0, 0, 0)';
    }
  };

  const handleChatPanePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (mobileScreen !== 'chat' || typeof window === 'undefined' || window.innerWidth >= 768) {
      return;
    }
    // Start edge swipe within left 38px edge of chat pane
    const rect = e.currentTarget.getBoundingClientRect();
    if (e.clientX - rect.left > 38) return;

    chatSwipeRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      locked: null,
    };
  };

  const handleChatPanePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const cs = chatSwipeRef.current;
    if (!cs.active || cs.pointerId !== e.pointerId) return;

    const dx = e.clientX - cs.startX;
    const dy = e.clientY - cs.startY;
    if (cs.locked === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) >= Math.abs(dx) || dx <= 0) {
        cs.locked = 'vertical';
        cs.active = false;
        return;
      }
      cs.locked = 'horizontal';
    }
    if (cs.locked !== 'horizontal') return;
    const nextDx = Math.max(0, dx);
    if (chatSwipeRafRef.current !== null) cancelAnimationFrame(chatSwipeRafRef.current);
    chatSwipeRafRef.current = requestAnimationFrame(() => {
      applyChatPaneTransform(nextDx, true);
    });
  };

  const handleChatPanePointerEnd = (e: React.PointerEvent<HTMLElement>) => {
    const cs = chatSwipeRef.current;
    if (!cs.active || cs.pointerId !== e.pointerId) return;
    cs.active = false;
    if (cs.locked !== 'horizontal') {
      cs.locked = null;
      return;
    }
    cs.locked = null;
    const dx = Math.max(0, e.clientX - cs.startX);
    const elapsed = Math.max(16, performance.now() - cs.startTime);
    const velocity = dx / elapsed;
    applyChatPaneTransform(0, false);

    if (dx >= 96 || (dx >= 40 && velocity >= 0.48)) {
      triggerHaptic('light');
      setMobileScreen('list');
    }
  };

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDropFile}
      className={`rk-msg-shell ${
        isImmersive
          ? 'w-full h-full min-h-0 flex-1 rounded-none border-0'
          : 'w-full h-full min-h-0 flex-1 rounded-[24px] sm:rounded-[28px] border'
      } overflow-hidden transition-colors grid grid-cols-1 grid-rows-[minmax(0,1fr)] md:grid-cols-[310px_1fr] lg:grid-cols-[345px_1fr] xl:grid-cols-[372px_1fr] ${
        isDark
          ? 'border-white/[0.1] shadow-[0_28px_72px_-24px_rgba(0,0,0,0.82)]'
          : 'border-[#231844]/10 shadow-[0_24px_60px_-20px_rgba(53,38,94,0.16)]'
      }`}
    >
      {/* =====================================================================
          LEFT SIDEBAR: Messages Header + Filter Bar + Status + Hairline Threads
         ===================================================================== */}
      <aside
        className={`rk-msg-sidebar flex flex-col h-full min-h-0 overflow-hidden md:border-r ${
          mobileScreen === 'list' ? 'flex' : 'hidden md:flex'
        } ${
          isDark
            ? 'md:border-white/[0.08]'
            : 'md:border-[#231844]/[0.08]'
        }`}
      >
        {/* Clean Atmospheric "Messages" Header */}
        <div className="px-4 pt-3.5 pb-2.5 shrink-0 space-y-3 border-b border-black/[0.06] dark:border-white/[0.07]">
          <div className="flex items-center justify-between gap-2">
            <h2
              className={`text-[18px] font-extrabold tracking-tight ${
                isDark ? 'text-[#F6F3FA]' : 'text-[#171426]'
              }`}
            >
              Messages
            </h2>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setIsAddStoryOpen(true);
              }}
              className={`h-8 px-2.5 rounded-full text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                isDark
                  ? 'bg-white/[0.08] hover:bg-white/[0.14] text-[#F49A6A]'
                  : 'bg-[#6C52B4]/10 hover:bg-[#6C52B4]/16 text-[#5B43A0]'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Status</span>
            </button>
          </div>

          {/* Search Pill */}
          <div
            className={`h-9.5 px-3.5 rounded-full flex items-center gap-2 transition-colors ${
              isDark
                ? 'bg-white/[0.08] text-[#F6F3FA] focus-within:bg-white/[0.12]'
                : 'bg-white/90 text-[#171426] border border-[#231844]/10 focus-within:border-[#6C52B4]/40'
            }`}
          >
            <Search className="w-3.5 h-3.5 opacity-60 shrink-0" />
            <input
              type="text"
              value={sidebarSearch}
              onChange={(e) => setSidebarSearch(e.target.value)}
              placeholder="Search chats..."
              className="w-full bg-transparent text-xs focus:outline-none placeholder:opacity-55"
            />
            {sidebarSearch && (
              <button
                type="button"
                onClick={() => setSidebarSearch('')}
                className="opacity-60 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Clean Interactive Filter Tabs (No outer boxed card) */}
          <div className="flex items-center gap-5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setSidebarFilter('all');
              }}
              className={`pb-1.5 relative transition-colors cursor-pointer whitespace-nowrap ${
                sidebarFilter === 'all'
                  ? isDark
                    ? 'text-[#F6F3FA]'
                    : 'text-[#171426]'
                  : isDark
                  ? 'text-white/45 hover:text-white/80'
                  : 'text-[#171426]/45 hover:text-[#171426]/80'
              }`}
            >
              <span>All</span>
              {sidebarFilter === 'all' && (
                <span className="absolute bottom-0 inset-x-0 h-[2px] rounded-full bg-[#F49A6A]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setSidebarFilter('unread');
              }}
              className={`pb-1.5 relative transition-colors cursor-pointer whitespace-nowrap ${
                sidebarFilter === 'unread'
                  ? isDark
                    ? 'text-[#F6F3FA]'
                    : 'text-[#171426]'
                  : isDark
                  ? 'text-white/45 hover:text-white/80'
                  : 'text-[#171426]/45 hover:text-[#171426]/80'
              }`}
            >
              <span>Unread</span>
              {sidebarFilter === 'unread' && (
                <span className="absolute bottom-0 inset-x-0 h-[2px] rounded-full bg-[#F49A6A]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setSidebarFilter('mentions');
              }}
              className={`pb-1.5 relative flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                sidebarFilter === 'mentions'
                  ? isDark
                    ? 'text-[#F6F3FA]'
                    : 'text-[#171426]'
                  : isDark
                  ? 'text-white/45 hover:text-white/80'
                  : 'text-[#171426]/45 hover:text-[#171426]/80'
              }`}
            >
              <span>Mentions</span>
              {totalUnreadMentions > 0 && (
                <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-[#F49A6A] text-[#161324] text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {totalUnreadMentions > 99 ? '99+' : totalUnreadMentions}
                </span>
              )}
              {sidebarFilter === 'mentions' && (
                <span className="absolute bottom-0 inset-x-0 h-[2px] rounded-full bg-[#F49A6A]" />
              )}
            </button>
          </div>
        </div>

        {/* Clean Unboxed Status Avatar Strip */}
        <div className="px-4 py-2.5 shrink-0 border-b border-black/[0.05] dark:border-white/[0.06]">
            <div className="hidden">
              <span>Status · 24h</span>
            </div>

            <div className="flex items-center gap-3 overflow-x-auto pb-0.5 no-scrollbar">
              {/* My Status */}
              <div className="flex flex-col items-center gap-1 shrink-0">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      if (myActiveStories.length > 0) {
                        setSelectedStoryId(myActiveStories[0].id);
                        setIsStoryViewerOpen(true);
                      } else {
                        setIsAddStoryOpen(true);
                      }
                    }}
                    className={`p-[2px] rounded-full cursor-pointer transition-transform active:scale-95 ${
                      myActiveStories.length > 0
                        ? 'bg-gradient-to-tr from-[#34C782] to-[#007AFF]'
                        : 'border border-dashed border-slate-400/60'
                    }`}
                    title={myActiveStories.length > 0 ? 'View my status' : 'Post new status'}
                  >
                    <div className={`p-0.5 rounded-full ${isDark ? 'bg-[#0D192E]' : 'bg-white'}`}>
                      <MemberAvatar name={myName} photoURL={myPhoto} size="sm" />
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('medium');
                      setIsAddStoryOpen(true);
                    }}
                    aria-label="Post new status story"
                    className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#34C782] text-white flex items-center justify-center ring-2 cursor-pointer ${
                      isDark ? 'ring-[#0D192E]' : 'ring-white'
                    }`}
                  >
                    <Plus className="w-2.5 h-2.5 stroke-[3]" />
                  </button>
                </div>
                <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 max-w-[50px] truncate">
                  My Status
                </span>
              </div>

              {/* Roommates' Active Stories */}
              {otherStoryAuthors.map((author) => (
                <div key={author.authorUid} className="flex flex-col items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      setReactTargetStoryId(author.latestStory.id);
                      const firstUnseen = author.stories.find(
                        (s) => !s.viewedBy?.includes(myUid)
                      );
                      setSelectedStoryId((firstUnseen || author.stories[0]).id);
                      setIsStoryViewerOpen(true);
                    }}
                    className={`p-[2px] rounded-full cursor-pointer transition-transform active:scale-95 ${
                      author.allViewed
                        ? 'bg-slate-300 dark:bg-slate-600'
                        : 'bg-gradient-to-tr from-[#34C782] via-[#007AFF] to-emerald-400'
                    }`}
                  >
                    <div
                      className={`p-0.5 rounded-full ${isDark ? 'bg-[#0D192E]' : 'bg-white'} ${
                        author.allViewed ? 'grayscale opacity-75' : ''
                      }`}
                    >
                      <MemberAvatar
                        name={author.authorName}
                        photoURL={author.authorPhotoURL}
                        size="sm"
                      />
                    </div>
                  </button>
                  <span
                    className={`text-[10px] max-w-[54px] truncate ${
                      author.allViewed
                        ? 'text-slate-400 font-medium'
                        : 'text-slate-800 dark:text-white font-bold'
                    }`}
                  >
                    {author.authorName.split(' ')[0]}
                  </span>
                </div>
              ))}
            </div>

            {/* Tap-to-React Quick Emoji Bar for Stories Inside Messenger */}
            {activeReactStory && (
              <div
                className={`mt-2 pt-2 border-t flex items-center justify-between gap-1.5 ${
                  isDark ? 'border-white/[0.08]' : 'border-slate-200/70'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  {otherStoryAuthors.length > 1 ? (
                    <select
                      aria-label="Select story author to react"
                      value={activeReactStory.id}
                      onChange={(e) => setReactTargetStoryId(e.target.value)}
                      className={`text-[10.5px] font-bold bg-transparent truncate max-w-[88px] focus:outline-none cursor-pointer ${
                        isDark ? 'text-slate-200' : 'text-slate-700'
                      }`}
                    >
                      {otherStoryAuthors.map((a) => (
                        <option
                          key={a.latestStory.id}
                          value={a.latestStory.id}
                          className={isDark ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'}
                        >
                          {a.authorName.split(' ')[0]}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-[10.5px] font-bold text-slate-600 dark:text-slate-300 truncate max-w-[78px]">
                      {activeReactStory.authorName.split(' ')[0]}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  {STORY_QUICK_REACTIONS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => handleQuickStoryReact(activeReactStory, emoji)}
                      title={`React ${emoji} to ${activeReactStory.authorName}'s story`}
                      className={`w-7 h-7 rounded-lg flex items-center justify-center text-sm transition-transform hover:scale-115 active:scale-90 cursor-pointer ${
                        isDark ? 'hover:bg-white/10' : 'hover:bg-slate-200/70'
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            )}
        </div>

        {/* Conversations List — Clean hairline rows matching reference UI */}
        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-black/[0.05] dark:divide-white/[0.07] no-scrollbar">
          {filteredThreads.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-1.5">
              <p className="text-xs font-bold text-slate-500 dark:text-slate-300">
                No {sidebarFilter !== 'all' ? sidebarFilter : ''} conversations
              </p>
              <p className="text-[11px] text-slate-400">
                {sidebarFilter === 'unread'
                  ? 'You are all caught up!'
                  : sidebarFilter === 'mentions'
                  ? 'No unread @mentions right now.'
                  : 'Try another search query.'}
              </p>
            </div>
          ) : (
            filteredThreads.map((thread) => {
              const isSelected = thread.id === activeThreadId;
              const isPeerTyping = Object.values(presenceMap).some(
                (p) =>
                  p.uid !== myUid &&
                  p.typingThreadId === thread.id &&
                  p.typingAt &&
                  clockTick - new Date(p.typingAt).getTime() < TYPING_WINDOW_MS
              );

              const previewLine = isPeerTyping
                ? 'Typing...'
                : thread.lastMsg
                ? `${
                    thread.lastMsg.senderUid === myUid
                      ? 'You: '
                      : thread.kind === 'group'
                      ? `${thread.lastMsg.senderName.split(' ')[0]}: `
                      : ''
                  }${getPreviewText(thread.lastMsg)}`
                : thread.kind === 'group'
                ? 'Room group conversation'
                : 'Tap to start direct chat';

              return (
                <button
                  key={thread.id}
                  type="button"
                  onClick={() => handleSelectThread(thread.id)}
                  className={`w-full px-4 py-3 flex items-center gap-3.5 text-left transition-colors cursor-pointer min-h-[68px] ${
                    isSelected
                      ? isDark
                        ? 'bg-white/[0.09]'
                        : 'bg-[#6C52B4]/[0.09]'
                      : isDark
                      ? 'hover:bg-white/[0.05]'
                      : 'hover:bg-[#6C52B4]/[0.04]'
                  }`}
                >
                  {/* Circular Avatar + Live Online Dot */}
                  <div className="relative shrink-0">
                    {thread.kind === 'ai' ? (
                      <AskSkyOrbAvatar
                        size="md"
                        state={
                          askSkyStreaming?.active && askSkyStreaming.threadId === thread.id
                            ? askSkyStreaming.partialText
                              ? 'streaming'
                              : 'thinking'
                            : 'idle'
                        }
                      />
                    ) : thread.kind === 'group' ? (
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center shadow-xs ${
                          isDark
                            ? 'bg-gradient-to-br from-emerald-500/30 to-sky-500/30 text-emerald-300 border border-white/15'
                            : 'bg-gradient-to-br from-[#1692FF] to-[#0070F3] text-white'
                        }`}
                      >
                        <Users className="w-5 h-5" />
                      </div>
                    ) : (
                      <MemberAvatar
                        name={thread.title}
                        photoURL={thread.photoURL}
                        size="md"
                      />
                    )}
                    {thread.isOnline && (
                      <span
                        className={`absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 ring-2 ${
                          isDark ? 'ring-[#0E211A]' : 'ring-white'
                        }`}
                      />
                    )}
                  </div>

                  {/* Title & 1-line Preview */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`text-[13.5px] font-bold truncate ${
                          isDark ? 'text-white' : 'text-slate-900'
                        }`}
                      >
                        {thread.title}
                      </span>
                      {thread.kind === 'ai' ? (
                        <span className="text-[10.5px] font-bold text-[#F49A6A] shrink-0">
                          AI
                        </span>
                      ) : (
                        thread.lastMsg && (
                          <span className="text-[11px] opacity-55 shrink-0 tabular-nums">
                            {formatChatTime(thread.lastMsg.createdAt)}
                          </span>
                        )
                      )}
                    </div>
                    <p
                      className={`text-[12px] truncate mt-0.5 ${
                        isPeerTyping
                          ? 'text-[#F49A6A] font-semibold'
                          : thread.kind === 'ai' && !thread.lastMsg
                          ? isDark
                            ? 'text-[#CBC2EA]'
                            : 'text-[#6C52B4]'
                          : isDark
                          ? 'text-white/55'
                          : 'text-[#171426]/60'
                      }`}
                    >
                      {thread.kind === 'ai' && !thread.lastMsg
                        ? 'Ask balances, splits & reminders...'
                        : previewLine}
                    </p>
                  </div>

                  {/* Unread / Mention Badges */}
                  <div className="flex items-center gap-1 shrink-0">
                    {thread.mentionCount > 0 && (
                      <span className="h-[21px] px-1.5 rounded-full bg-[#F49A6A] text-[#161324] text-[10.5px] font-bold flex items-center justify-center gap-0.5 tabular-nums">
                        <span>@</span>
                        <span>{thread.mentionCount}</span>
                      </span>
                    )}
                    {thread.unreadCount > 0 && thread.mentionCount === 0 && (
                      <span
                        className={`min-w-[21px] h-[21px] px-1.5 rounded-full text-[10.5px] font-bold flex items-center justify-center tabular-nums ${
                          isDark
                            ? 'bg-white/[0.14] text-[#F6F3FA]'
                            : 'bg-[#6C52B4] text-white'
                        }`}
                      >
                        {thread.unreadCount > 99 ? '99+' : thread.unreadCount}
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* =====================================================================
          RIGHT PANE: Active Conversation Thread (144Hz Slide + Drag-Back)
         ===================================================================== */}
      <section
        ref={chatPaneRef}
        onPointerDown={handleChatPanePointerDown}
        onPointerMove={handleChatPanePointerMove}
        onPointerUp={handleChatPanePointerEnd}
        onPointerCancel={handleChatPanePointerEnd}
        className={`rk-msg-chat-bg relative flex flex-col h-full min-h-0 overflow-hidden will-change-transform ${
          mobileScreen === 'chat' ? 'flex rk-slide-right-144 md:animate-none' : 'hidden md:flex'
        }`}
      >
        {/* 1. Curved Atmospheric Chat Header Bar */}
        <header
          className="rk-msg-header px-3.5 sm:px-5 pt-[max(0.75rem,env(safe-area-inset-top))] md:pt-3 pb-3 flex items-center justify-between gap-2 shrink-0 backdrop-blur-xl"
        >
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            {/* Mobile Back to Thread List Button */}
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setMobileScreen('list');
              }}
              aria-label="Back to conversations"
              className={`md:hidden w-10 h-10 rounded-xl flex items-center justify-center shrink-0 cursor-pointer ${
                isDark
                  ? 'bg-white/[0.06] text-slate-200 hover:bg-white/[0.1]'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            {/* Selected Chat Avatar + Green Online Dot */}
            <div className="relative shrink-0">
              {activeThread?.kind === 'ai' ? (
                <AskSkyOrbAvatar
                  size="md"
                  state={
                    askSkyStreaming?.active && askSkyStreaming.threadId === activeThreadId
                      ? askSkyStreaming.partialText
                        ? 'streaming'
                        : 'thinking'
                      : synthesizingMsgId
                      ? 'speaking'
                      : 'idle'
                  }
                />
              ) : activeThread?.kind === 'group' ? (
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center ${
                    isDark
                      ? 'bg-gradient-to-br from-emerald-500/30 to-sky-500/30 text-emerald-300 border border-white/15'
                      : 'bg-gradient-to-br from-[#1692FF] to-[#0070F3] text-white'
                  }`}
                >
                  <Users className="w-5 h-5" />
                </div>
              ) : (
                <MemberAvatar
                  name={activeThread?.title || 'Chat'}
                  photoURL={activeThread?.photoURL}
                  size="md"
                />
              )}
              {activeThread?.isOnline && (
                <span
                  className={`absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 ring-2 ${
                    isDark ? 'ring-[#0B1914]' : 'ring-white'
                  }`}
                />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  className={`text-sm sm:text-[15px] font-bold truncate ${
                    isDark ? 'text-white' : 'text-slate-900'
                  }`}
                >
                  {activeThread?.title || 'Room Chat'}
                </h2>
                <span
                  className={`hidden sm:inline-flex px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide shrink-0 ${
                    isDark
                      ? 'bg-[#007AFF]/20 text-sky-300'
                      : 'bg-[#007AFF]/10 text-[#0070F3]'
                  }`}
                >
                  {activeThread?.kind === 'ai' ? 'AI' : 'HD'}
                </span>
              </div>
              <p
                className={`text-[11px] truncate ${
                  typingUsersInActiveThread.length > 0 ||
                  (askSkyStreaming?.active && askSkyStreaming.threadId === activeThreadId)
                    ? 'text-[#007AFF] font-semibold'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {activeSubtitle}
              </p>
            </div>
          </div>

          {/* Right Header Actions: Ask Sky Speed/Think Switcher, Pinned, Media Vault, Quick Poll, Search */}
          <div className="flex items-center gap-1 shrink-0">
            {/* Ask Sky Fast vs Deep Think Toggle (inline on sm+, compact sub-bar on narrow phones) */}
            <div
              className={`hidden sm:flex items-center p-0.5 rounded-xl border text-[10.5px] font-bold mr-0.5 ${
                isDark
                  ? 'bg-white/[0.04] border-white/[0.08]'
                  : 'bg-slate-100 border-slate-200/80'
              }`}
              title="Ask Sky Reasoning Mode"
            >
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setAskSkyMode('fast');
                }}
                className={`px-2 py-1 rounded-lg flex items-center gap-1 cursor-pointer transition-colors ${
                  askSkyMode === 'fast'
                    ? isDark
                      ? 'bg-[#F49A6A] text-[#161324] shadow-2xs'
                      : 'bg-[#6C52B4] text-white shadow-2xs'
                    : isDark
                    ? 'text-slate-300'
                    : 'text-[#35265E]/75'
                }`}
              >
                <Zap className="w-3 h-3" />
                <span>Fast</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setAskSkyMode('deep');
                }}
                className={`px-2 py-1 rounded-lg flex items-center gap-1 cursor-pointer transition-colors ${
                  askSkyMode === 'deep'
                    ? isDark
                      ? 'bg-[#F49A6A] text-[#161324] shadow-2xs'
                      : 'bg-[#6C52B4] text-white shadow-2xs'
                    : isDark
                    ? 'text-slate-300'
                    : 'text-[#35265E]/75'
                }`}
              >
                <Brain className="w-3 h-3" />
                <span>Think</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setAskSkyVoiceReply((prev) => !prev);
                }}
                title="AI Voice Message Replies"
                className={`px-2 py-1 rounded-lg flex items-center gap-1 cursor-pointer transition-colors ${
                  askSkyVoiceReply
                    ? isDark
                      ? 'bg-[#F49A6A] text-[#161324] shadow-2xs'
                      : 'bg-[#6C52B4] text-white shadow-2xs'
                    : isDark
                    ? 'text-slate-300'
                    : 'text-[#35265E]/75'
                }`}
              >
                <Volume2 className="w-3 h-3" />
                <span className="hidden md:inline">Voice</span>
              </button>
            </div>
            {onOpenSkyCall && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('medium');
                  onOpenSkyCall(activeThread?.kind === 'ai' ? 'friend' : 'room');
                }}
                title="Voice-to-Voice Call with Sky AI"
                className="h-9 px-3 rounded-xl text-white text-[11px] font-bold flex items-center gap-1.5 shadow-sm hover:brightness-110 active:scale-95 transition-all cursor-pointer shrink-0"
                style={{ background: 'var(--rk-gradient)' }}
              >
                <PhoneCall className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Call Sky</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setIsFullscreen((v) => !v);
              }}
              title={isFullscreen ? 'Exit Full Screen' : 'Full Screen Chat'}
              aria-label={isFullscreen ? 'Exit full screen chat' : 'Open full screen chat'}
              className={`hidden md:flex w-9 h-9 rounded-xl items-center justify-center transition-colors cursor-pointer shrink-0 ${
                isFullscreen
                  ? 'text-white'
                  : isDark
                  ? 'hover:bg-white/[0.08] text-slate-300'
                  : 'hover:bg-slate-100 text-slate-600'
              }`}
              style={isFullscreen ? { background: 'var(--rk-pill-active-bg)', color: 'var(--rk-pill-active-text)' } : undefined}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            {onOpenMemoryVault && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  onOpenMemoryVault();
                }}
                title="Sky Personal Memory Vault"
                aria-label="Open Sky Memory Vault"
                className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  isDark
                    ? 'hover:bg-white/[0.08] text-sky-300'
                    : 'hover:bg-sky-50 text-[#0A84FF]'
                }`}
              >
                <Brain className="w-4 h-4" />
              </button>
            )}
            {activeThread?.kind === 'ai' && activeThreadMessages.length > 0 && (
              clearingAiConfirm ? (
                <div className="flex items-center gap-1 mr-0.5">
                  <button
                    type="button"
                    disabled={clearingAiBusy}
                    onClick={handleClearAiHistory}
                    className="h-8 px-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10.5px] font-bold cursor-pointer disabled:opacity-50"
                  >
                    {clearingAiBusy ? 'Clearing...' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setClearingAiConfirm(false)}
                    className={`h-8 px-2 rounded-lg text-[10.5px] font-semibold cursor-pointer ${
                      isDark ? 'bg-white/10 text-slate-300' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    setClearingAiConfirm(true);
                  }}
                  title="Clear RoomKhata AI history"
                  className={`h-9 px-2 rounded-xl flex items-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    isDark
                      ? 'hover:bg-rose-500/15 text-slate-300 hover:text-rose-300'
                      : 'hover:bg-rose-50 text-slate-600 hover:text-rose-600'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Clear</span>
                </button>
              )
            )}
            {pinnedMessages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  setIsPinnedExpanded((prev) => !prev);
                }}
                aria-label="Pinned messages"
                title="Pinned messages"
                className={`h-10 px-2.5 rounded-xl flex items-center gap-1 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  isPinnedExpanded
                    ? 'bg-amber-500/20 text-amber-500'
                    : isDark
                    ? 'hover:bg-white/[0.08] text-slate-300'
                    : 'hover:bg-slate-200/70 text-slate-600'
                }`}
              >
                <Pin className="w-4 h-4" />
                <span>{pinnedMessages.length}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setIsPollModalOpen(true);
              }}
              aria-label="Create live poll"
              title="Create Poll"
              className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl items-center justify-center transition-colors cursor-pointer ${
                activeThread?.kind === 'ai' ? 'hidden sm:flex' : 'flex'
              } ${
                isDark
                  ? 'hover:bg-white/[0.08] text-slate-300 hover:text-white'
                  : 'hover:bg-slate-200/70 text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setIsVaultOpen(true);
              }}
              aria-label="Open shared media and files"
              title="Media & Files Vault"
              className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl items-center justify-center transition-colors cursor-pointer ${
                activeThread?.kind === 'ai' ? 'hidden sm:flex' : 'flex'
              } ${
                isDark
                  ? 'hover:bg-white/[0.08] text-slate-300 hover:text-white'
                  : 'hover:bg-slate-200/70 text-slate-600 hover:text-slate-900'
              }`}
            >
              <FolderOpen className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setIsSearchOpen((prev) => !prev);
                if (isSearchOpen) setSearchQuery('');
              }}
              aria-label="Search in conversation"
              title="Search messages"
              className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                isSearchOpen
                  ? 'bg-[#007AFF]/15 text-[#007AFF]'
                  : isDark
                  ? 'hover:bg-white/[0.08] text-slate-300 hover:text-white'
                  : 'hover:bg-slate-200/70 text-slate-600 hover:text-slate-900'
              }`}
            >
              {isSearchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Compact Mobile Sub-Bar for AI Mode (prevents header crowding on 320px–639px screens) */}
        {activeThread?.kind === 'ai' && (
          <div
            className={`sm:hidden px-3 py-1.5 border-b flex items-center justify-between gap-2 shrink-0 ${
              isDark
                ? 'border-white/[0.07] bg-white/[0.02]'
                : 'border-[var(--rk-border)] bg-white/70'
            }`}
          >
            <div
              className={`flex items-center flex-1 p-0.5 rounded-xl border text-[11px] font-bold ${
                isDark
                  ? 'bg-white/[0.04] border-white/[0.08]'
                  : 'bg-slate-100 border-slate-200/80'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setAskSkyMode('fast');
                }}
                className={`flex-1 min-h-[34px] px-2 rounded-lg flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                  askSkyMode === 'fast'
                    ? isDark
                      ? 'bg-[#F49A6A] text-[#161324] shadow-2xs'
                      : 'bg-[#6C52B4] text-white shadow-2xs'
                    : isDark
                    ? 'text-slate-300'
                    : 'text-[#35265E]/75'
                }`}
              >
                <Zap className="w-3 h-3 shrink-0" />
                <span>Fast</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setAskSkyMode('deep');
                }}
                className={`flex-1 min-h-[34px] px-2 rounded-lg flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                  askSkyMode === 'deep'
                    ? isDark
                      ? 'bg-[#F49A6A] text-[#161324] shadow-2xs'
                      : 'bg-[#6C52B4] text-white shadow-2xs'
                    : isDark
                    ? 'text-slate-300'
                    : 'text-[#35265E]/75'
                }`}
              >
                <Brain className="w-3 h-3 shrink-0" />
                <span>Think</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setAskSkyVoiceReply((prev) => !prev);
                }}
                className={`flex-1 min-h-[34px] px-2 rounded-lg flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                  askSkyVoiceReply
                    ? isDark
                      ? 'bg-[#F49A6A] text-[#161324] shadow-2xs'
                      : 'bg-[#6C52B4] text-white shadow-2xs'
                    : isDark
                    ? 'text-slate-300'
                    : 'text-[#35265E]/75'
                }`}
              >
                <Volume2 className="w-3 h-3 shrink-0" />
                <span>Voice</span>
              </button>
            </div>
          </div>
        )}

        {/* Pinned Messages Collapsible Strip */}
        {pinnedMessages.length > 0 && (
          <div
            className={`px-4 py-2 border-b shrink-0 ${
              isDark
                ? 'border-white/[0.06] bg-amber-500/[0.06]'
                : 'border-amber-200/70 bg-amber-50/75'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                if (!isPinnedExpanded) {
                  scrollToMessage(pinnedMessages[pinnedMessages.length - 1].id);
                }
                setIsPinnedExpanded((prev) => !prev);
              }}
              className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Pin className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span className="text-[11px] font-bold text-amber-600 dark:text-amber-300 shrink-0">
                  Pinned ({pinnedMessages.length})
                </span>
                <span className="text-xs text-slate-600 dark:text-slate-300 truncate">
                  {getPreviewText(pinnedMessages[pinnedMessages.length - 1])}
                </span>
              </div>
              <span className="text-[11px] font-semibold text-[#007AFF] shrink-0">
                {isPinnedExpanded ? 'Hide' : 'Jump'}
              </span>
            </button>

            {isPinnedExpanded && (
              <div className="mt-2 space-y-1.5 max-h-36 overflow-y-auto">
                {pinnedMessages.map((pm) => (
                  <div
                    key={pm.id}
                    className={`px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-xs ${
                      isDark ? 'bg-white/[0.05]' : 'bg-white/85'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        scrollToMessage(pm.id);
                        setIsPinnedExpanded(false);
                      }}
                      className="flex-1 min-w-0 text-left truncate cursor-pointer"
                    >
                      <span className="font-bold">{pm.senderName}: </span>
                      <span className="opacity-85">{getPreviewText(pm)}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTogglePin(pm)}
                      className="text-[11px] font-semibold text-rose-500 hover:underline shrink-0 cursor-pointer"
                    >
                      Unpin
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Expandable In-Thread Search Bar */}
        {isSearchOpen && (
          <div
            className={`px-4 py-2 border-b flex items-center gap-2 shrink-0 animate-fade-in ${
              isDark
                ? 'border-white/[0.08] bg-white/[0.02]'
                : 'border-slate-200/70 bg-white/40'
            }`}
          >
            <Search className="w-4 h-4 text-[#007AFF] shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search in ${activeThread?.title || 'chat'}...`}
              autoFocus
              className={`w-full bg-transparent text-xs sm:text-sm font-medium focus:outline-none placeholder:text-slate-400 ${
                isDark ? 'text-white' : 'text-slate-900'
              }`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs font-semibold text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        )}

        {/* 2. Messages Stream */}
        <div
          ref={messagesContainerRef}
          onScroll={handleMessagesScroll}
          className={`flex-1 min-h-0 overflow-y-auto overscroll-contain px-[clamp(0.75rem,3vw,2rem)] py-4 space-y-2.5 no-scrollbar ${
            activeThread?.kind === 'ai' ? 'lg:px-[max(2rem,calc(50%-28rem))]' : ''
          }`}
          onClick={() => {
            if (activeActionMsgId) setActiveActionMsgId(null);
          }}
        >
          {loadingMessages ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-[#007AFF]" />
              <span className="text-xs font-medium">Syncing conversation...</span>
            </div>
          ) : messageRows.length === 0 ? (
            activeThread?.kind === 'ai' && !searchQuery ? (
              <AskSkyStarterHero
                isDark={isDark}
                onOpenSkyCall={onOpenSkyCall}
                onOpenMemoryVault={onOpenMemoryVault}
                onSelectPrompt={(starterText) => {
                  triggerHaptic('selection');
                  runAskSkyPrompt({
                    rawPrompt: starterText,
                    targetThreadId: activeThreadId,
                    alsoSendUserPrompt: true,
                  });
                }}
              />
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center px-6 py-10 space-y-4">
                <div className="w-16 h-16 rounded-3xl flex items-center justify-center bg-[#007AFF]/12 border border-[#007AFF]/20 text-[#007AFF]">
                  <MessageCircle className="w-8 h-8" />
                </div>
                <div className="max-w-sm space-y-1.5">
                  <h3
                    className={`text-sm sm:text-base font-bold ${
                      isDark ? 'text-white' : 'text-slate-900'
                    }`}
                  >
                    {searchQuery
                      ? 'No matching messages'
                      : `Start chatting in ${activeThread?.title || 'Room'}`}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {searchQuery
                      ? 'Try another keyword, poll question, or filename.'
                      : 'Drag left on any message to reply, send voice notes, HD photos, files & polls.'}
                  </p>
                </div>
              </div>
            )
          ) : (
            messageRows.map((row) => {
              if (row.kind === 'date') {
                return (
                  <div key={row.id} className="flex justify-center py-2">
                    <span
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold ${
                        isDark
                          ? 'bg-white/[0.06] text-slate-300'
                          : 'bg-slate-200/70 text-slate-600'
                      }`}
                    >
                      {row.label}
                    </span>
                  </div>
                );
              }

              const { msg, showSenderHeader } = row;
              const isAi = Boolean(msg.isAiResponse);
              const isMe = !isAi && msg.senderUid === myUid;
              const displaySenderName = isAi ? msg.aiSenderName || 'Ask Sky' : msg.senderName;
              const canDelete = msg.senderUid === myUid || isAdmin;
              const canEdit = isMe && msg.mediaType === 'text';
              const seenByOthers = (msg.seenBy || []).some((u) => u !== msg.senderUid);
              const isActionOpen = activeActionMsgId === msg.id;
              const isHighlighted = highlightedMsgId === msg.id;

              const reactionGroups = (msg.reactions || []).reduce<
                Record<string, { count: number; reactedByMe: boolean }>
              >((acc, r) => {
                if (!acc[r.emoji]) {
                  acc[r.emoji] = { count: 0, reactedByMe: false };
                }
                acc[r.emoji].count += 1;
                if (r.uid === myUid) acc[r.emoji].reactedByMe = true;
                return acc;
              }, {});

              const totalPollVotes =
                msg.mediaType === 'poll'
                  ? new Set(
                      (msg.pollOptions || []).flatMap((o) => o.voterUids)
                    ).size
                  : 0;

              const isFreshMsg = Date.now() - Date.parse(msg.createdAt) < 12000;
              return (
                <motion.div
                  key={msg.id}
                  initial={isFreshMsg ? { opacity: 0, y: 8, scale: 0.98 } : false}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  ref={(el) => {
                    messageRefs.current[msg.id] = el;
                  }}
                  className={`flex flex-col transition-all duration-300 rounded-2xl ${
                    isMe ? 'items-end' : 'items-start'
                  } ${showSenderHeader ? 'mt-3' : 'mt-1'} ${
                    isHighlighted
                      ? 'ring-2 ring-[#007AFF]/60 bg-[#007AFF]/10 p-1.5'
                      : ''
                  }`}
                >
                  {/* Reference-matched Meta Line ABOVE the Bubble */}
                  {showSenderHeader && (
                    <div
                      className={`flex items-center gap-1.5 mb-1 px-1.5 text-[11px] ${
                        isMe ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      {isMe ? (
                        <>
                          <span className="text-slate-400 tabular-nums">
                            {formatChatTime(msg.createdAt)}
                          </span>
                          <span
                            className={`font-bold ${
                              isDark ? 'text-slate-200' : 'text-slate-800'
                            }`}
                          >
                            {myName.split(' ')[0]}
                          </span>
                        </>
                      ) : (
                        <>
                          {isAi && <AskSkyOrbAvatar size="xs" state="idle" />}
                          <span
                            className={`font-bold ${
                              isAi
                                ? 'text-[#0A84FF]'
                                : isDark
                                ? 'text-slate-200'
                                : 'text-slate-800'
                            }`}
                          >
                            {displaySenderName}
                          </span>
                          {isAi && msg.aiMode && (
                            <span
                              className={`inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-md text-[10px] font-semibold ${
                                msg.aiMode === 'deep'
                                  ? isDark
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'bg-emerald-500/12 text-emerald-700'
                                  : isDark
                                  ? 'bg-[#0A84FF]/20 text-sky-300'
                                  : 'bg-[#0A84FF]/10 text-[#0070F3]'
                              }`}
                            >
                              {msg.aiMode === 'deep' ? 'Deep' : 'Fast'}
                              {msg.aiLatencyMs ? ` · ${(msg.aiLatencyMs / 1000).toFixed(1)}s` : ''}
                            </span>
                          )}
                          <span className="text-slate-400 tabular-nums">
                            {formatChatTime(msg.createdAt)}
                          </span>
                        </>
                      )}
                      {msg.isPinned && (
                        <Pin className="w-3 h-3 text-amber-500 inline" />
                      )}
                    </div>
                  )}

                  {/* 144Hz Drag-Left-to-Reply Wrapper on EVERY Real Conversation Bubble */}
                  <SwipeToReplyBubble
                    msg={{ ...msg, senderName: displaySenderName }}
                    isMe={isMe}
                    onTriggerReply={handleReplyClick}
                  >
                    <div className="group relative flex items-end gap-1.5 w-full">
                      {/* Main Frosted / Blue / Ask Sky Bubble */}
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          if (msg.mediaType !== 'image' && msg.mediaType !== 'poll') {
                            setActiveActionMsgId((prev) =>
                              prev === msg.id ? null : msg.id
                            );
                          }
                        }}
                        className={`px-4 py-2.5 transition-all relative overflow-hidden ${
                          isMe
                            ? 'rk-msg-bubble-out'
                            : isAi
                            ? isDark
                              ? 'rounded-[20px] rounded-bl-[6px] bg-gradient-to-br from-[#2B204A]/92 via-[#18132B]/92 to-[#1D1633]/92 backdrop-blur-xl border border-[#F49A6A]/28 text-[#F6F3FA] shadow-[0_8px_24px_-12px_rgba(0,0,0,0.6)]'
                              : 'rounded-[20px] rounded-bl-[6px] bg-gradient-to-br from-[#FFF4ED] via-white to-[#F2ECFA] backdrop-blur-xl border border-[#6C52B4]/22 text-[#171426] shadow-[0_6px_18px_-10px_rgba(82,58,152,0.16)]'
                            : 'rk-msg-bubble-in'
                        }`}
                      >
                      {isAi && (
                        <span
                          aria-hidden="true"
                          className="absolute top-0 inset-x-4 h-[1.5px] bg-gradient-to-r from-transparent via-[#F49A6A]/75 to-transparent pointer-events-none"
                        />
                      )}
                      {/* Reply Quote Inside Bubble */}
                      {msg.replyTo && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            scrollToMessage(msg.replyTo!.messageId);
                          }}
                          className={`w-full text-left mb-2 px-2.5 py-1.5 rounded-xl border-l-2 text-xs cursor-pointer ${
                            isAi && isDark
                              ? 'bg-white/[0.08] border-[#F49A6A] text-[#F6F3FA]'
                              : isMe
                              ? 'bg-[#2E2158]/10 border-[#4B3A82] text-[#151126]'
                              : 'bg-[#6C52B4]/8 border-[#6C52B4] text-[#28213D]'
                          }`}
                        >
                          <p className="font-bold text-[10.5px] opacity-90 truncate">
                            {msg.replyTo.senderName}
                          </p>
                          <p className="text-[11px] opacity-80 truncate max-w-[220px]">
                            {msg.replyTo.previewText}
                          </p>
                        </button>
                      )}

                      {/* HD IMAGE CONTENT */}
                      {msg.mediaType === 'image' && (
                        <div className="space-y-1.5">
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenHdLightbox(msg);
                            }}
                            className="relative rounded-2xl overflow-hidden cursor-pointer group/img bg-black/20 max-w-[260px] sm:max-w-[310px]"
                          >
                            <img
                              src={msg.thumbnailUrl || msg.mediaUrl}
                              alt={msg.fileName || 'Shared HD photo'}
                              loading="lazy"
                              className="w-full max-h-[290px] object-cover transition-transform duration-200 group-hover/img:scale-[1.02]"
                            />
                            <div className="absolute top-2 left-2 px-2 py-0.5 rounded-lg bg-black/55 backdrop-blur-md text-white text-[10px] font-bold flex items-center gap-1 border border-white/15">
                              <Sparkles className="w-3 h-3 text-emerald-400" />
                              <span>
                                HD
                                {msg.imageWidth && msg.imageHeight
                                  ? ` · ${msg.imageWidth}×${msg.imageHeight}`
                                  : ''}
                              </span>
                            </div>
                            <div className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-black/50 backdrop-blur-md text-white opacity-90 group-hover/img:opacity-100">
                              <Maximize2 className="w-3.5 h-3.5" />
                            </div>
                          </div>

                          {msg.text && (
                            <RichMessageText
                              text={msg.text}
                              isMe={isMe}
                              isDark={isDark}
                            />
                          )}
                        </div>
                      )}

                      {/* VOICE MESSAGE CONTENT */}
                      {msg.mediaType === 'voice' && roomId && (
                        <div className="space-y-2">
                          <VoiceBubblePlayer
                            roomId={roomId}
                            msg={msg}
                            isMe={isMe}
                            isDark={isDark}
                            onError={onNotifyError}
                          />
                          {msg.text && (
                            <RichMessageText
                              text={msg.text}
                              isMe={isMe}
                              isDark={isDark}
                            />
                          )}
                          {msg.aiLinks && msg.aiLinks.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {msg.aiLinks.map((lnk) => (
                                <button
                                  key={`${lnk.label}-${lnk.targetTab || lnk.url}`}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    triggerHaptic('selection');
                                    if (lnk.targetTab && onNavigateToTab) {
                                      onNavigateToTab(lnk.targetTab);
                                    } else if (lnk.url) {
                                      window.open(lnk.url, '_blank', 'noopener,noreferrer');
                                    }
                                  }}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                                    isDark
                                      ? 'bg-[#0A84FF]/20 hover:bg-[#0A84FF]/30 border-[#0A84FF]/40 text-sky-200'
                                      : 'bg-white hover:bg-sky-50 border-[#0A84FF]/30 text-[#0070F3]'
                                  }`}
                                >
                                  <span>{lnk.label}</span>
                                  <ArrowUpRight className="w-3 h-3" />
                                </button>
                              ))}
                            </div>
                          )}
                          {isAi && roomId && (msg.aiActions?.length || /\b(owe|owes|pay|upi|settle|baaki|hisab)\b/i.test(msg.text || '')) && (
                            <AskSkyActionCards
                              roomId={roomId}
                              messageId={msg.id}
                              actions={msg.aiActions}
                              actionStatuses={msg.aiActionStatuses}
                              members={members}
                              myUid={myUid}
                              myName={myName}
                              myPhotoURL={myPhoto}
                              isAdmin={isAdmin}
                              salarySettings={salarySettings}
                              debtsToPayWithUpi={
                                /\b(owe|owes|pay|upi|settle|baaki|hisab)\b/i.test(msg.text || '')
                                  ? financialSummary.debtRelations
                                      .filter((d) => d.fromUid === myUid && d.amountPaise > 0)
                                      .map((d) => {
                                        const payee = members.find((m) => m.uid === d.toUid);
                                        return payee?.upiId ? { debt: d, upiId: payee.upiId } : null;
                                      })
                                      .filter((x): x is { debt: DebtRelation; upiId: string } => Boolean(x))
                                      .slice(0, 2)
                                  : []
                              }
                              isDark={isDark}
                              onNotifySuccess={onNotifySuccess}
                              onNotifyError={onNotifyError}
                              onOpenUpiDebt={(d) => setUpiModalDebt(d)}
                            />
                          )}
                          {!isAi && (
                            <div className="flex justify-end">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleAskSkyForVoiceMessage(msg);
                                }}
                                disabled={Boolean(askSkyStreaming?.active)}
                                className={`inline-flex items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${
                                  isMe
                                    ? 'bg-[#2E2158]/14 hover:bg-[#2E2158]/22 text-[#1E163D]'
                                    : 'bg-[#6C52B4]/12 hover:bg-[#6C52B4]/20 text-[#4B3A82]'
                                }`}
                              >
                                <Sparkles className="w-3 h-3" />
                                <span>Ask Sky Reply</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {/* FILE ATTACHMENT CONTENT */}
                      {msg.mediaType === 'file' && (
                        <div className="space-y-1.5">
                          <div
                            className={`flex items-center gap-3 p-2.5 rounded-2xl min-w-[215px] sm:min-w-[260px] ${
                              isMe
                                ? 'bg-[#2E2158]/10 border border-[#2E2158]/12'
                                : 'bg-[#6C52B4]/[0.07] border border-[#6C52B4]/15'
                            }`}
                          >
                            <div
                              className={`w-10 h-10 rounded-xl flex flex-col items-center justify-center shrink-0 font-extrabold text-[9.5px] ${
                                isMe
                                  ? 'bg-[#2E2158]/15 text-[#2E2158]'
                                  : 'bg-[#6C52B4]/15 text-[#4B3A82]'
                              }`}
                            >
                              <FileText className="w-4 h-4 mb-0.5" />
                              <span>{getFileExtension(msg.fileName)}</span>
                            </div>

                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-bold truncate">
                                {msg.fileName || 'Document'}
                              </p>
                              <p className="text-[10.5px] font-mono text-[#52496B]">
                                {formatBytes(msg.fileSize || 0)}
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDownloadAttachment(msg);
                              }}
                              disabled={isDownloadingId === msg.id}
                              aria-label="Download file"
                              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-95 ${
                                isMe
                                  ? 'bg-[#2E2158]/16 hover:bg-[#2E2158]/24 text-[#1E163D]'
                                  : 'bg-[#6C52B4]/15 hover:bg-[#6C52B4]/22 text-[#4B3A82]'
                              }`}
                            >
                              {isDownloadingId === msg.id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Download className="w-4 h-4" />
                              )}
                            </button>
                          </div>

                          {msg.text && (
                            <RichMessageText
                              text={msg.text}
                              isMe={isMe}
                              isDark={isDark}
                            />
                          )}
                        </div>
                      )}

                      {/* INTERACTIVE POLL CONTENT */}
                      {msg.mediaType === 'poll' && (
                        <div className="min-w-[235px] sm:min-w-[285px] space-y-2.5">
                          <div className="flex items-start gap-2">
                            <BarChart3
                              className={`w-4 h-4 mt-0.5 shrink-0 ${
                                isMe ? 'text-[#2E2158]' : 'text-[#6C52B4]'
                              }`}
                            />
                            <p className="text-[13.5px] font-bold leading-snug">
                              {msg.pollQuestion}
                            </p>
                          </div>

                          <div className="space-y-1.5">
                            {(msg.pollOptions || []).map((opt) => {
                              const votedByMe = opt.voterUids.includes(myUid);
                              const totalOptionVotes = (msg.pollOptions || []).reduce(
                                (sum, o) => sum + o.voterUids.length,
                                0
                              );
                              const pct =
                                totalOptionVotes > 0
                                  ? Math.round(
                                      (opt.voterUids.length / totalOptionVotes) * 100
                                    )
                                  : 0;

                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleVotePoll(msg.id, opt.id);
                                  }}
                                  className={`relative w-full text-left px-3 py-2 rounded-xl overflow-hidden border transition-all cursor-pointer ${
                                    votedByMe
                                      ? 'border-[#4B3A82] bg-[#6C52B4]/16'
                                      : 'border-[#2E2158]/16 bg-[#2E2158]/[0.05] hover:bg-[#2E2158]/[0.1]'
                                  }`}
                                >
                                  <div
                                    style={{ width: `${pct}%` }}
                                    className="absolute inset-y-0 left-0 transition-all duration-300 bg-[#6C52B4]/22"
                                  />
                                  <div className="relative flex items-center justify-between gap-2 text-xs">
                                    <span className="font-semibold flex items-center gap-1.5 truncate">
                                      {votedByMe && <Check className="w-3.5 h-3.5 shrink-0" />}
                                      <span className="truncate">{opt.label}</span>
                                    </span>
                                    <span className="font-mono text-[11px] font-bold shrink-0 tabular-nums">
                                      {pct}% ({opt.voterUids.length})
                                    </span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>

                          <p className="text-[10.5px] font-medium text-[#52496B]">
                            {totalPollVotes} {totalPollVotes === 1 ? 'vote' : 'votes'} ·{' '}
                            {msg.pollAllowMultiple ? 'Multiple choice' : 'Single choice'}
                          </p>
                        </div>
                      )}

                      {/* TEXT MESSAGE CONTENT */}
                      {msg.mediaType === 'text' && msg.text && (
                        <div className="space-y-2">
                          <RichMessageText text={msg.text} isMe={isMe} isDark={isDark} />
                          {isAi && msg.aiLinks && msg.aiLinks.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {msg.aiLinks.map((lnk) => (
                                <button
                                  key={`${lnk.label}-${lnk.targetTab || lnk.url}`}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    triggerHaptic('selection');
                                    if (lnk.targetTab && onNavigateToTab) {
                                      onNavigateToTab(lnk.targetTab);
                                    } else if (lnk.url) {
                                      window.open(lnk.url, '_blank', 'noopener,noreferrer');
                                    }
                                  }}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                                    isDark
                                      ? 'bg-[#F49A6A]/18 hover:bg-[#F49A6A]/28 border-[#F49A6A]/35 text-[#FFD7BF]'
                                      : 'bg-white hover:bg-[#F5F2FA] border-[#6C52B4]/25 text-[#4B3A82]'
                                  }`}
                                >
                                  <span>{lnk.label}</span>
                                  <ArrowUpRight className="w-3 h-3" />
                                </button>
                              ))}
                            </div>
                          )}
                          {isAi && roomId && (msg.aiActions?.length || /\b(owe|owes|pay|upi|settle|baaki|hisab)\b/i.test(msg.text || '')) && (
                            <AskSkyActionCards
                              roomId={roomId}
                              messageId={msg.id}
                              actions={msg.aiActions}
                              actionStatuses={msg.aiActionStatuses}
                              members={members}
                              myUid={myUid}
                              myName={myName}
                              myPhotoURL={myPhoto}
                              isAdmin={isAdmin}
                              salarySettings={salarySettings}
                              debtsToPayWithUpi={
                                /\b(owe|owes|pay|upi|settle|baaki|hisab)\b/i.test(msg.text || '')
                                  ? financialSummary.debtRelations
                                      .filter((d) => d.fromUid === myUid && d.amountPaise > 0)
                                      .map((d) => {
                                        const payee = members.find((m) => m.uid === d.toUid);
                                        return payee?.upiId ? { debt: d, upiId: payee.upiId } : null;
                                      })
                                      .filter((x): x is { debt: DebtRelation; upiId: string } => Boolean(x))
                                      .slice(0, 2)
                                  : []
                              }
                              isDark={isDark}
                              onNotifySuccess={onNotifySuccess}
                              onNotifyError={onNotifyError}
                              onOpenUpiDebt={(d) => setUpiModalDebt(d)}
                            />
                          )}
                          {isAi && (
                            <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleCopyAiResponse(msg);
                                }}
                                className={`inline-flex items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded-lg transition-colors cursor-pointer ${
                                  isDark
                                    ? 'bg-white/[0.06] hover:bg-white/[0.12] text-slate-200'
                                    : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700'
                                }`}
                              >
                                {copiedMsgId === msg.id ? (
                                  <Check className="w-3 h-3 text-emerald-500" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                <span>{copiedMsgId === msg.id ? 'Copied' : 'Copy'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRegenerateAiMessage(msg);
                                }}
                                disabled={Boolean(askSkyStreaming?.active)}
                                className={`inline-flex items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${
                                  isDark
                                    ? 'bg-white/[0.06] hover:bg-white/[0.12] text-slate-200'
                                    : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700'
                                }`}
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Regenerate</span>
                              </button>
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.94 }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleConvertAiTextToVoice(msg);
                                }}
                                disabled={synthesizingMsgId === msg.id}
                                className={`inline-flex items-center gap-1.5 text-[10.5px] font-semibold px-2.5 py-1 rounded-lg transition-colors cursor-pointer disabled:opacity-75 ${
                                  isDark
                                    ? 'bg-[#0A84FF]/15 hover:bg-[#0A84FF]/25 text-[#66B2FF]'
                                    : 'bg-[#0A84FF]/10 hover:bg-[#0A84FF]/20 text-[#0070F3]'
                                }`}
                              >
                                {synthesizingMsgId === msg.id ? (
                                  <AskSkyWaveEqualizer active colorClass="bg-[#0A84FF]" />
                                ) : (
                                  <Volume2 className="w-3 h-3" />
                                )}
                                <span>
                                  {synthesizingMsgId === msg.id ? 'Creating Voice...' : 'Voice Note'}
                                </span>
                              </motion.button>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Footer Metadata: Edited tag + Read Receipt */}
                      {(msg.isEdited || isMe) && (
                        <div
                          className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] ${
                            isMe ? 'text-[#2E2158]/70' : 'text-[#5A5270]'
                          }`}
                        >
                          {msg.isEdited && <span>Edited</span>}
                          {isMe &&
                            (seenByOthers ? (
                              <CheckCheck className="w-3.5 h-3.5 text-[#3D2B78]" />
                            ) : (
                              <Check className="w-3 h-3 text-[#2E2158]/75" />
                            ))}
                        </div>
                      )}
                    </div>

                    {/* Quick Hover / Tap Action Trigger */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        triggerHaptic('light');
                        setActiveActionMsgId((prev) =>
                          prev === msg.id ? null : msg.id
                        );
                      }}
                      aria-label="Message actions"
                      className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-opacity cursor-pointer ${
                        isActionOpen
                          ? 'opacity-100'
                          : 'opacity-40 sm:opacity-0 sm:group-hover:opacity-100'
                      } ${
                        isDark
                          ? 'bg-white/[0.08] text-slate-300 hover:text-white'
                          : 'bg-white/85 text-slate-600 hover:text-slate-900 shadow-xs'
                      }`}
                    >
                      <SmilePlus className="w-3.5 h-3.5" />
                    </button>

                    {/* Floating Advanced Actions & Reactions Popover */}
                    {isActionOpen && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className={`ios-glass-panel absolute -top-12 z-20 flex items-center gap-0.5 px-2 py-1 rounded-2xl animate-scale-up shadow-xl ${
                          isMe ? 'right-0' : 'left-0'
                        }`}
                      >
                        {QUICK_REACTIONS.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => handleToggleReaction(msg.id, emoji)}
                            className="w-7 h-7 rounded-xl hover:bg-white/15 flex items-center justify-center text-sm transition-transform hover:scale-115 cursor-pointer"
                          >
                            {emoji}
                          </button>
                        ))}
                        <div className="w-px h-4 bg-slate-400/30 mx-0.5" />
                        <button
                          type="button"
                          onClick={() => handleReplyClick({ ...msg, senderName: displaySenderName })}
                          title="Reply"
                          className="w-7 h-7 rounded-xl hover:bg-[#007AFF]/15 text-[#007AFF] flex items-center justify-center cursor-pointer"
                        >
                          <Reply className="w-3.5 h-3.5" />
                        </button>
                        {msg.mediaType === 'voice' && (
                          <button
                            type="button"
                            onClick={() => handleAskSkyForVoiceMessage(msg)}
                            title="Ask Sky to reply in text"
                            className="w-7 h-7 rounded-xl hover:bg-sky-500/15 text-[#0A84FF] flex items-center justify-center cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleTogglePin(msg)}
                          title={msg.isPinned ? 'Unpin' : 'Pin'}
                          className={`w-7 h-7 rounded-xl hover:bg-amber-500/15 flex items-center justify-center cursor-pointer ${
                            msg.isPinned ? 'text-amber-500' : 'text-slate-400 hover:text-amber-500'
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                        {(msg.text || msg.pollQuestion) && (
                          <button
                            type="button"
                            onClick={() => handleCopyText(msg)}
                            title="Copy"
                            className="w-7 h-7 rounded-xl hover:bg-slate-500/15 text-slate-400 hover:text-slate-200 flex items-center justify-center cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => handleStartEdit(msg)}
                            title="Edit"
                            className="w-7 h-7 rounded-xl hover:bg-emerald-500/15 text-emerald-500 flex items-center justify-center cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDeleteMessage(msg)}
                            title="Delete"
                            className="w-7 h-7 rounded-xl hover:bg-rose-500/15 text-rose-500 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                    </div>
                  </SwipeToReplyBubble>

                  {/* Reaction Pills Below Bubble */}
                  {Object.keys(reactionGroups).length > 0 && (
                    <div
                      className={`flex items-center gap-1 mt-1 flex-wrap ${
                        isMe ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      {Object.entries(reactionGroups).map(([emoji, info]) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => handleToggleReaction(msg.id, emoji)}
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold flex items-center gap-1 transition-all cursor-pointer border ${
                            info.reactedByMe
                              ? 'bg-[#007AFF]/15 border-[#007AFF]/40 text-[#007AFF] dark:text-sky-300'
                              : isDark
                              ? 'bg-white/[0.06] border-white/[0.1] text-slate-300'
                              : 'bg-white/85 border-slate-200 text-slate-700'
                          }`}
                        >
                          <span>{emoji}</span>
                          {info.count > 1 && <span className="font-mono">{info.count}</span>}
                        </button>
                      ))}
                    </div>
                  )}
                </motion.div>
              );
            })
          )}
          {/* Real-Time Animated Streaming Ask Sky AI Bubble */}
          <AnimatePresence>
            {askSkyStreaming?.active && askSkyStreaming.threadId === activeThreadId && (
              <AskSkyStreamingBubble
                mode={askSkyStreaming.mode}
                partialText={askSkyStreaming.partialText}
                isDark={isDark}
                onStop={() => {
                  triggerHaptic('light');
                  askSkyAbortRef.current?.abort();
                  setAskSkyStreaming(null);
                }}
                renderContent={(txt) => (
                  <RichMessageText text={txt} isMe={false} isDark={isDark} />
                )}
              />
            )}
          </AnimatePresence>

          {askSkyNotice && askSkyNotice.threadId === activeThreadId && !askSkyStreaming?.active && (
            <div
              className={`mt-2 max-w-[88%] rounded-2xl border p-3 text-xs space-y-2 ${
                isDark
                  ? 'bg-amber-500/10 border-amber-400/25 text-amber-100'
                  : 'bg-amber-50 border-amber-200 text-amber-950'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="leading-relaxed">{askSkyNotice.message}</p>
                <button
                  type="button"
                  onClick={() => setAskSkyNotice(null)}
                  aria-label="Dismiss notice"
                  className="p-0.5 rounded-lg opacity-70 hover:opacity-100 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {askSkyNotice.isPreviewGate && isNativeOrBundledShell() && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('medium');
                    const isOwner =
                      (currentUser?.email || '').trim().toLowerCase() === ADMIN_OWNER_EMAIL;
                    void openExternalBrowserUrl(getPreferredWebOrigin(isOwner));
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open in Chrome</span>
                </button>
              )}
            </div>
          )}

          {/* Real-Time Animated Typing Indicator Bubble Inside Chat Stream */}
          {typingUsersInActiveThread.length > 0 && (
            <div className="flex flex-col items-start mt-2 animate-fade-in">
              <div className="flex items-center gap-1.5 mb-1 px-1.5 text-[11px]">
                <span
                  className={`font-bold ${
                    isDark ? 'text-slate-300' : 'text-slate-700'
                  }`}
                >
                  {typingUsersInActiveThread
                    .map((p) => p.name.split(' ')[0])
                    .join(', ')}
                </span>
                <span className="text-[#007AFF] font-semibold">is typing...</span>
              </div>

              <div
                className={`rounded-[20px] px-4 py-3 inline-flex items-center gap-2 ${
                  isDark
                    ? 'bg-white/[0.09] backdrop-blur-xl border border-white/[0.1]'
                    : 'bg-[#E9ECEF]/95 backdrop-blur-xl border border-white/80 shadow-xs'
                }`}
              >
                <MemberAvatar
                  name={typingUsersInActiveThread[0].name}
                  photoURL={typingUsersInActiveThread[0].photoURL}
                  size="xs"
                />
                <div className="flex items-center gap-1 px-1">
                  <span
                    className="w-2 h-2 rounded-full bg-[#007AFF] animate-bounce"
                    style={{ animationDelay: '0ms' }}
                  />
                  <span
                    className="w-2 h-2 rounded-full bg-[#007AFF] animate-bounce"
                    style={{ animationDelay: '150ms' }}
                  />
                  <span
                    className="w-2 h-2 rounded-full bg-[#007AFF] animate-bounce"
                    style={{ animationDelay: '300ms' }}
                  />
                </div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Manual Jump-to-Latest Button (appears only when user scrolls up) */}
        {showScrollBottomBtn && (
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                scrollMessagesToBottom('smooth');
              }}
              aria-label="Scroll to latest messages"
              className={`absolute right-4 bottom-3 z-20 w-10 h-10 rounded-full border shadow-lg flex items-center justify-center cursor-pointer transition-transform active:scale-95 ${
                isDark
                  ? 'bg-[#102920]/95 border-emerald-400/25 text-emerald-300 hover:bg-[#17392d]'
                  : 'bg-white/95 border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <ArrowDown className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Upload Progress Strip */}
        {uploadState.active && (
          <div
            className={`px-4 py-2 border-t flex items-center gap-3 shrink-0 ${
              isDark
                ? 'border-white/[0.08] bg-[#007AFF]/10 text-sky-200'
                : 'border-sky-200 bg-sky-50/90 text-sky-900'
            }`}
          >
            <Loader2 className="w-4 h-4 animate-spin text-[#007AFF] shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between text-[11px] font-semibold mb-1">
                <span className="truncate">{uploadState.stage}</span>
                <span className="font-mono">{uploadState.percent}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-black/15 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-[#007AFF] rounded-full transition-all duration-200"
                  style={{ width: `${uploadState.percent}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Staged Attachment Preview Strip */}
        {stagedAttachment && (
          <div
            className={`px-4 py-2.5 border-t flex items-center justify-between gap-3 shrink-0 animate-slide-up ${
              isDark
                ? 'border-white/[0.08] bg-white/[0.04]'
                : 'border-slate-200/75 bg-white/70'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              {stagedAttachment.kind === 'image' && stagedAttachment.previewUrl ? (
                <img
                  src={stagedAttachment.previewUrl}
                  alt="Preview"
                  className="w-12 h-12 rounded-xl object-cover border border-[#007AFF]/30 shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-xl bg-[#007AFF]/15 text-[#007AFF] flex items-center justify-center shrink-0">
                  <Paperclip className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`text-xs font-bold truncate ${
                      isDark ? 'text-white' : 'text-slate-900'
                    }`}
                  >
                    {stagedAttachment.file.name}
                  </span>
                  {stagedAttachment.kind === 'image' && (
                    <span className="px-1.5 py-0.2 rounded-md text-[9.5px] font-bold bg-[#007AFF]/15 text-[#007AFF] shrink-0">
                      HD Lossless
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {formatBytes(stagedAttachment.file.size)} · Caption optional
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={clearStagedAttachment}
              aria-label="Remove attachment"
              className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-500 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Editing Banner */}
        {editingMsg && (
          <div
            className={`px-4 py-2 border-t flex items-center justify-between gap-2 shrink-0 animate-slide-up ${
              isDark
                ? 'border-white/[0.08] bg-emerald-500/[0.08]'
                : 'border-emerald-200/80 bg-emerald-50/75'
            }`}
          >
            <div className="border-l-2 border-emerald-500 pl-2.5 min-w-0">
              <p className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                Editing message
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-300 truncate">
                {editingMsg.text}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingMsg(null);
                setTextInput('');
              }}
              aria-label="Cancel edit"
              className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-500 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Reply Context Strip */}
        {replyTo && (
          <div
            className={`px-4 py-2 border-t flex items-center justify-between gap-2 shrink-0 animate-slide-up ${
              isDark
                ? 'border-white/[0.08] bg-white/[0.04]'
                : 'border-slate-200/75 bg-white/70'
            }`}
          >
            <div className="border-l-2 border-[#007AFF] pl-2.5 min-w-0">
              <p className="text-[11px] font-bold text-[#007AFF] truncate">
                Replying to {replyTo.senderName}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-300 truncate">
                {replyTo.previewText}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              aria-label="Cancel reply"
              className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-500 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Persistent Animated Quick Starter Prompt Strip inside active Ask Sky AI thread */}
        <AnimatePresence>
          {activeThread?.kind === 'ai' && activeThreadMessages.length > 0 && !askSkyStreaming?.active && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              transition={{ duration: 0.2 }}
              className={`px-3 py-1.5 border-t flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 ${
                isDark
                  ? 'border-white/[0.06] bg-white/[0.015]'
                  : 'border-slate-200/70 bg-slate-50/75'
              }`}
            >
              {[
                'Aaj 300 ka rashan sabme split kr do',
                'Meri aaj 12h shift mark kr do',
                'Milk 2L grocery me add kro',
                'Who owes whom?',
                'Smart spend insights & budget check',
                'Draft polite rent reminder for group',
              ].map((chip) => (
                <motion.button
                  key={chip}
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.94 }}
                  onClick={() => {
                    triggerHaptic('selection');
                    runAskSkyPrompt({
                      rawPrompt: chip,
                      targetThreadId: activeThreadId,
                      alsoSendUserPrompt: true,
                    });
                  }}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                    isDark
                      ? 'bg-white/[0.05] hover:bg-[#0A84FF]/18 border-white/10 hover:border-[#0A84FF]/40 text-slate-200'
                      : 'bg-white hover:bg-sky-50 border-slate-200 hover:border-[#0A84FF]/40 text-slate-700 shadow-2xs'
                  }`}
                >
                  {chip}
                </motion.button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Inline @sky Active Banner inside Group / DM threads */}
        <AnimatePresence>
          {activeThread?.kind !== 'ai' && askSkyInlineEnabled && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              transition={{ duration: 0.18 }}
              className={`px-3.5 py-2 border-t flex items-center justify-between gap-2 shrink-0 ${
                isDark
                  ? 'border-[#0A84FF]/30 bg-gradient-to-r from-[#0A84FF]/15 via-[#0A84FF]/8 to-emerald-500/10 text-sky-200'
                  : 'border-[#0A84FF]/25 bg-gradient-to-r from-[#EAF4FF] via-white to-[#ECFDF5] text-slate-800'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <AskSkyOrbAvatar size="xs" state="thinking" />
                <span className="text-[11.5px] font-bold truncate">
                  Ask Sky AI active — will reply in this chat
                </span>
              </div>
              <button
                type="button"
                onClick={() => setAskSkyInlineEnabled(false)}
                aria-label="Disable inline Ask Sky"
                className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-[#0A84FF]/15 hover:bg-[#0A84FF]/25 text-[#0A84FF] cursor-pointer shrink-0"
              >
                Off
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 3. Signature Capsule Composer Bar (Camera · Pill[+ Input AskSky] · Send/Mic) */}
        <div className="rk-msg-composer-bar px-3 sm:px-4 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:py-3 shrink-0 relative z-20">
          {/* @Mention Autocomplete Popover */}
          {mentionQuery !== null && mentionSuggestions.length > 0 && (
            <div
              className={`absolute bottom-full left-3 right-3 mb-2 p-1.5 rounded-2xl border shadow-2xl z-30 backdrop-blur-xl max-w-xs animate-scale-up ${
                isDark
                  ? 'bg-[#0F221B]/95 border-white/12 text-white'
                  : 'bg-white/95 border-slate-200 text-slate-900'
              }`}
            >
              <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <AtSign className="w-3 h-3 text-[#007AFF]" />
                <span>Mention roommate</span>
              </div>
              {mentionSuggestions.map((item) => (
                <button
                  key={item.uid}
                  type="button"
                  onClick={() => handleSelectMention(item)}
                  className={`w-full px-2.5 py-2 rounded-xl flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                    isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-slate-100'
                  }`}
                >
                  {item.uid === 'ask_sky' ? (
                    <AskSkyOrbAvatar size="xs" state="idle" />
                  ) : item.uid === 'all' ? (
                    <div className="w-7 h-7 rounded-full bg-[#007AFF]/15 text-[#007AFF] flex items-center justify-center shrink-0">
                      <Users className="w-3.5 h-3.5" />
                    </div>
                  ) : (
                    <MemberAvatar name={item.label} photoURL={item.photoURL} size="xs" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="text-xs font-bold truncate">{item.label}</p>
                    </div>
                    <p className="text-[10.5px] text-[#007AFF]">@{item.handle}</p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Hidden File Inputs */}
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleStageFile(f, 'image');
              e.target.value = '';
            }}
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="*/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleStageFile(f, 'file');
              e.target.value = '';
            }}
          />

          {isRecording ? (
            /* Live Voice Recorder Bar */
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={cancelVoiceRecording}
                aria-label="Cancel voice recording"
                className="w-11 h-11 rounded-2xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-500 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                <Trash2 className="w-5 h-5" />
              </button>

              <div
                className={`flex-1 h-11 px-3.5 rounded-2xl border flex items-center gap-3 min-w-0 ${
                  isDark
                    ? 'bg-white/[0.06] border-rose-500/35 text-white'
                    : 'bg-white/90 border-rose-400/50 text-slate-900'
                }`}
              >
                <span className="font-mono text-xs font-bold text-rose-500 tabular-nums shrink-0">
                  {formatDuration(recordSeconds)}
                </span>

                <div className="flex-1 flex items-center gap-1 h-6 overflow-hidden">
                  {liveWaveBars.map((amp, i) => (
                    <div
                      key={i}
                      style={{ height: `${Math.max(18, Math.round(amp * 100))}%` }}
                      className="flex-1 rounded-full bg-rose-500/80 transition-all duration-100"
                    />
                  ))}
                </div>

                <span className="hidden sm:inline text-[11px] font-medium text-slate-400 shrink-0">
                  Recording...
                </span>
              </div>

              <button
                type="button"
                onClick={stopAndSendVoice}
                aria-label="Stop and send voice note"
                className="w-11 h-11 rounded-2xl bg-gradient-to-b from-[#1794FF] to-[#0070F3] text-white flex items-center justify-center shrink-0 cursor-pointer shadow-[0_6px_18px_-4px_rgba(0,112,243,0.5)] transition-transform active:scale-95"
              >
                <Square className="w-4 h-4 fill-current" />
              </button>
            </div>
          ) : (
            /* Reference-inspired Capsule Composer Bar: Camera · Pill(+ Input AskSky) · Send/Mic */
            <div className="flex items-end gap-2">
              {/* Quick Camera / Photo Trigger (left, matching reference) */}
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  photoInputRef.current?.click();
                }}
                aria-label="Send photo"
                title="Send HD photo"
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors active:scale-95 mb-0.5 ${
                  isDark
                    ? 'text-[#F6F3FA]/85 hover:text-[#F49A6A] hover:bg-white/[0.08]'
                    : 'text-[#35265E]/80 hover:text-[#6C52B4] hover:bg-[#6C52B4]/10'
                }`}
              >
                <Camera className="w-5 h-5" />
              </button>

              {/* High-Contrast Rounded Capsule Input containing + Attach & optional Ask Sky */}
              <div
                className={`flex-1 rounded-full pl-1.5 pr-2 py-1 flex items-end gap-1.5 min-h-[44px] transition-shadow ${
                  askSkyInlineEnabled || activeThread?.kind === 'ai'
                    ? isDark
                      ? 'bg-[#F6F3FA] text-[#161324] ring-2 ring-[#F49A6A]/70 shadow-lg'
                      : 'bg-white text-[#171426] ring-2 ring-[#6C52B4]/45 shadow-sm'
                    : isDark
                    ? 'bg-[#F6F3FA] text-[#161324] shadow-[0_6px_20px_-8px_rgba(0,0,0,0.5)]'
                    : 'bg-white text-[#171426] border border-[#231844]/12 shadow-xs focus-within:border-[#6C52B4]/45'
                }`}
              >
                <div className="relative shrink-0 mb-0.5" ref={attachMenuRef}>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      setIsAttachMenuOpen((prev) => !prev);
                    }}
                    aria-label="Attach photo, file, or poll"
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-all active:scale-95 ${
                      isAttachMenuOpen
                        ? 'bg-[#6C52B4] text-white rotate-45'
                        : 'bg-[#161324]/8 text-[#35265E] hover:bg-[#161324]/15'
                    }`}
                  >
                    <Plus className="w-4 h-4 stroke-[2.2]" />
                  </button>

                  {isAttachMenuOpen && (
                    <div
                      className={`ios-glass-panel absolute bottom-12 left-0 w-56 p-1.5 rounded-2xl z-30 animate-scale-up space-y-1 ${
                        isDark ? 'text-slate-100' : 'text-slate-900 bg-white/95 border border-slate-200 shadow-2xl'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('light');
                          photoInputRef.current?.click();
                        }}
                        className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-left transition-colors cursor-pointer ${
                          isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-slate-100'
                        }`}
                      >
                        <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                          <ImageIcon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold">HD Photo</p>
                          <p className="text-[10.5px] text-slate-400 truncate">
                            Original lossless quality
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('light');
                          fileInputRef.current?.click();
                        }}
                        className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-left transition-colors cursor-pointer ${
                          isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-slate-100'
                        }`}
                      >
                        <div className="w-9 h-9 rounded-xl bg-[#6C52B4]/15 text-[#6C52B4] flex items-center justify-center shrink-0">
                          <FileText className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold">File / Document</p>
                          <p className="text-[10.5px] text-slate-400 truncate">
                            PDF, Docs, ZIP up to 25 MB
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('light');
                          setIsAttachMenuOpen(false);
                          setIsPollModalOpen(true);
                        }}
                        className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-left transition-colors cursor-pointer ${
                          isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-slate-100'
                        }`}
                      >
                        <div className="w-9 h-9 rounded-xl bg-[#F49A6A]/20 text-[#D97742] flex items-center justify-center shrink-0">
                          <BarChart3 className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold">Quick Poll</p>
                          <p className="text-[10.5px] text-slate-400 truncate">
                            Vote with roommates live
                          </p>
                        </div>
                      </button>
                    </div>
                  )}
                </div>

                <textarea
                  ref={textInputRef}
                  rows={1}
                  autoCorrect="on"
                  autoCapitalize="sentences"
                  spellCheck={true}
                  enterKeyHint="send"
                  value={textInput}
                  onChange={(e) => handleTextChange(e.target.value)}
                  onFocus={() => {
                    if (window.scrollY !== 0) {
                      window.scrollTo(0, 0);
                    }
                  }}
                  onPaste={handleComposerPaste}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  placeholder={
                    editingMsg
                      ? 'Edit message...'
                      : stagedAttachment
                      ? 'Add a caption...'
                      : activeThread?.kind === 'ai'
                      ? `Ask Sky (${askSkyMode === 'deep' ? 'Deep' : 'Fast'})...`
                      : askSkyInlineEnabled
                      ? `Ask Sky in ${activeThread?.title || 'chat'}...`
                      : 'Send a message...'
                  }
                  className="flex-1 bg-transparent text-[#161324] text-base sm:text-sm leading-[1.4] resize-none min-h-[24px] max-h-[136px] py-1.5 px-1 focus:outline-none placeholder:text-[#161324]/45 no-scrollbar"
                />

                {/* Subtle Inline Ask Sky Trigger (inside right of capsule on Group/DM) */}
                {activeThread?.kind !== 'ai' && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('selection');
                      setAskSkyInlineEnabled((prev) => !prev);
                      textInputRef.current?.focus({ preventScroll: true });
                    }}
                    title="Ask Sky AI to reply inside this conversation"
                    aria-label="Toggle Ask Sky AI reply"
                    className={`h-8 px-2 rounded-full flex items-center gap-1 shrink-0 cursor-pointer transition-all active:scale-95 mb-0.5 ${
                      askSkyInlineEnabled
                        ? 'bg-[#6C52B4] text-white'
                        : 'text-[#6C52B4] hover:bg-[#6C52B4]/10'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline text-[11px] font-bold whitespace-nowrap">
                      Sky
                    </span>
                  </button>
                )}
              </div>

              {/* Clean Right Send / Mic Button (warm amber-coral accent) */}
              {textInput.trim() || stagedAttachment || editingMsg ? (
                <button
                  type="button"
                  onClick={handleSend}
                  disabled={uploadState.active || Boolean(askSkyStreaming?.active)}
                  aria-label={editingMsg ? 'Save edit' : 'Send message'}
                  className="w-10 h-10 rounded-full bg-gradient-to-br from-[#F49A6A] to-[#D97254] hover:brightness-105 disabled:opacity-50 text-[#161324] flex items-center justify-center shrink-0 cursor-pointer shadow-[0_6px_18px_-4px_rgba(244,154,106,0.45)] transition-transform active:scale-95 mb-0.5"
                >
                  {editingMsg ? (
                    <Check className="w-5 h-5 stroke-[2.5]" />
                  ) : (
                    <Send className="w-4 h-4 ml-0.5" />
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startVoiceRecording}
                  disabled={uploadState.active}
                  aria-label="Record voice message"
                  title="Record voice message"
                  className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-all active:scale-95 mb-0.5 disabled:opacity-50 ${
                    isDark
                      ? 'text-[#F6F3FA] hover:text-[#F49A6A] hover:bg-white/[0.08]'
                      : 'text-[#35265E] hover:text-[#6C52B4] hover:bg-[#6C52B4]/10'
                  }`}
                >
                  <Mic className="w-5 h-5" />
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Modals & Drawers */}
      <PollCreatorModal
        isOpen={isPollModalOpen}
        isDark={isDark}
        threadTitle={activeThread?.title || 'Room'}
        onClose={() => setIsPollModalOpen(false)}
        onSubmit={handleCreatePoll}
      />

      <MediaVaultDrawer
        isOpen={isVaultOpen}
        isDark={isDark}
        threadTitle={activeThread?.title || 'Room'}
        messages={activeThreadMessages}
        downloadingId={isDownloadingId}
        onClose={() => setIsVaultOpen(false)}
        onOpenImage={(msg) => {
          setIsVaultOpen(false);
          handleOpenHdLightbox(msg);
        }}
        onDownloadFile={handleDownloadAttachment}
        onJumpToMessage={scrollToMessage}
      />

      {/* WhatsApp-Style Status Story Creator & Viewer Inside Messenger */}
      <AddStoryModal
        isOpen={isAddStoryOpen}
        onClose={() => setIsAddStoryOpen(false)}
        onNotifySuccess={onNotifySuccess}
        onNotifyError={onNotifyError}
      />

      <StoryViewerModal
        isOpen={isStoryViewerOpen}
        onClose={() => setIsStoryViewerOpen(false)}
        stories={activeStories}
        initialStoryId={selectedStoryId}
        onNotifySuccess={onNotifySuccess}
        onNotifyError={onNotifyError}
      />

      {/* Fullscreen HD Photo Lightbox Modal (portaled above dock & navbar) */}
      {lightboxMsg &&
        (typeof document !== 'undefined'
          ? createPortal(
              <div
                role="dialog"
                aria-modal="true"
                className="fixed inset-0 z-[200] bg-black/92 backdrop-blur-xl flex flex-col animate-fade-in"
                onClick={() => setLightboxMsg(null)}
              >
                <div
                  className="px-4 py-3 flex items-center justify-between gap-3 border-b border-white/10 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white truncate">
                      {lightboxMsg.senderName}
                    </p>
                    <p className="text-[11px] text-slate-300 truncate">
                      HD Original
                      {lightboxMsg.imageWidth && lightboxMsg.imageHeight
                        ? ` · ${lightboxMsg.imageWidth}×${lightboxMsg.imageHeight}`
                        : ''}
                      {lightboxMsg.fileSize ? ` · ${formatBytes(lightboxMsg.fileSize)}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleDownloadAttachment(lightboxMsg)}
                      disabled={isDownloadingId === lightboxMsg.id}
                      className="px-3 py-2 rounded-xl bg-[#007AFF] hover:bg-[#0066DD] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      {isDownloadingId === lightboxMsg.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      <span>Download HD</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setLightboxMsg(null)}
                      aria-label="Close HD preview"
                      className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                <div
                  className="flex-1 min-h-0 flex items-center justify-center p-4 overflow-hidden relative"
                  onClick={() => setLightboxMsg(null)}
                >
                  {lightboxLoadingPct < 100 && (
                    <div className="absolute top-4 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-xl bg-black/70 border border-white/15 text-white text-xs font-semibold flex items-center gap-2 z-10">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#007AFF]" />
                      <span>Loading Full HD ({lightboxLoadingPct}%)</span>
                    </div>
                  )}
                  <img
                    src={lightboxHdUrl || lightboxMsg.thumbnailUrl || lightboxMsg.mediaUrl}
                    alt={lightboxMsg.fileName || 'Full HD Photo'}
                    onClick={(e) => e.stopPropagation()}
                    className="max-w-full max-h-full object-contain rounded-xl shadow-2xl"
                  />
                </div>

                {lightboxMsg.text && (
                  <div
                    className="px-6 py-4 text-center text-sm text-white/90 bg-black/60 border-t border-white/10 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {lightboxMsg.text}
                  </div>
                )}
              </div>,
              document.body
            )
          : null)}

      {/* Contextual 1-Tap UPI Payment Modal triggered from Ask Sky chat */}
      <UPIQRCodeModal
        isOpen={Boolean(upiModalDebt)}
        onClose={() => setUpiModalDebt(null)}
        payeeName={upiModalDebt?.toName || 'Roommate'}
        payeeUpiId={members.find((m) => m.uid === upiModalDebt?.toUid)?.upiId}
        amountPaise={upiModalDebt?.amountPaise || 0}
        onMarkPaidAndNotify={
          upiModalDebt && roomId && myUid
            ? async () => {
                const today = new Date().toISOString().slice(0, 10);
                await settlementService.addSettlement(
                  roomId,
                  {
                    fromUid: upiModalDebt.fromUid,
                    fromName: upiModalDebt.fromName,
                    toUid: upiModalDebt.toUid,
                    toName: upiModalDebt.toName,
                    amountPaise: upiModalDebt.amountPaise,
                    date: today,
                    note: 'Paid via Ask Sky UPI Quick Pay',
                  },
                  myUid
                );
                await messengerService.sendTextMessage(roomId, {
                  threadId: ROOM_THREAD_ID,
                  senderUid: myUid,
                  senderName: myName,
                  senderPhotoURL: myPhoto,
                  text: `Paid ${formatINR(upiModalDebt.amountPaise)} to ${upiModalDebt.toName} via UPI and settled on Room Khata!`,
                });
                onNotifySuccess(`Recorded ${formatINR(upiModalDebt.amountPaise)} payment to ${upiModalDebt.toName}!`);
              }
            : undefined
        }
      />
    </div>
  );
};
