import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../../context/AuthContext';
import { useMusic } from '../../context/MusicContext';
import {
  prewarmSkyLiveAudio,
  SkyCallMode,
  SkyCallStatus,
  SkyCallVoice,
  SkyLiveCallController,
  SkyLiveTranscriptTurn,
} from '../../services/skyLiveService';
import { skyMemoryService } from '../../services/skyMemoryService';
import {
  ADMIN_OWNER_EMAIL,
  getPreferredWebOrigin,
  isNativeOrBundledShell,
} from '../../services/apiBase';
import { openExternalBrowserUrl } from '../../lib/appPermissions';
import { triggerHaptic } from '../../lib/haptics';
import { AiMemoryItem } from '../../types';
import {
  PhoneOff,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  HeartHandshake,
  Home,
  Brain,
  Sparkles,
  Send,
  RefreshCw,
  ExternalLink,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  AudioLines,
  Check,
  X,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  userName: string;
  memories: AiMemoryItem[];
  roomContextSummary: string;
  personalSummary?: string;
  initialMode?: SkyCallMode;
  onOpenMemoryVault: () => void;
  onNotifySuccess?: (msg: string) => void;
  onNotifyError?: (err: string) => void;
}

const VOICE_OPTIONS: Array<{ id: SkyCallVoice; label: string; tone: string }> = [
  { id: 'Zephyr', label: 'Zephyr', tone: 'Warm Best Friend' },
  { id: 'Kore', label: 'Kore', tone: 'Clear & Gentle' },
  { id: 'Aoede', label: 'Aoede', tone: 'Expressive' },
  { id: 'Puck', label: 'Puck', tone: 'Upbeat & Playful' },
  { id: 'Charon', label: 'Charon', tone: 'Deep & Calm' },
  { id: 'Fenrir', label: 'Fenrir', tone: 'Grounded' },
];

const WAVE_BAR_DELAYS = [0, 0.14, 0.28, 0.1, 0.22];
const WAVE_BAR_HEIGHTS = [0.55, 0.9, 1, 0.85, 0.6];

export const SkyLiveCallModal: React.FC<Props> = ({
  isOpen,
  onClose,
  userName,
  memories,
  roomContextSummary,
  personalSummary,
  initialMode = 'friend',
  onOpenMemoryVault,
  onNotifySuccess,
  onNotifyError,
}) => {
  const { currentUser } = useAuth();
  const { setCallDucking } = useMusic();

  const [mode, setMode] = useState<SkyCallMode>(initialMode);
  const [voice, setVoice] = useState<SkyCallVoice>(
    initialMode === 'friend' ? 'Zephyr' : 'Kore'
  );
  const [status, setStatus] = useState<SkyCallStatus>('idle');
  const [statusDetail, setStatusDetail] = useState('Ready to connect...');
  const [muted, setMuted] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [needsAudioTap, setNeedsAudioTap] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [turns, setTurns] = useState<SkyLiveTranscriptTurn[]>([]);
  const [hintText, setHintText] = useState('');
  const [retryNonce, setRetryNonce] = useState(0);
  const [voiceMenuOpen, setVoiceMenuOpen] = useState(false);
  const [transcriptExpanded, setTranscriptExpanded] = useState(false);
  const [showTextNudge, setShowTextNudge] = useState(false);
  const [liveSpeaker, setLiveSpeaker] = useState<'idle' | 'user' | 'sky'>('idle');

  const controllerRef = useRef<SkyLiveCallController | null>(null);
  const turnsRef = useRef<SkyLiveTranscriptTurn[]>([]);
  const memoriesRef = useRef<AiMemoryItem[]>(memories);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const orbRef = useRef<HTMLDivElement | null>(null);
  const haloRef = useRef<HTMLDivElement | null>(null);
  const micLevelRef = useRef(0);
  const speakerLevelRef = useRef(0);
  const orbRafRef = useRef<number | null>(null);
  const speakerStateRef = useRef<'idle' | 'user' | 'sky'>('idle');
  const voiceMenuRef = useRef<HTMLDivElement | null>(null);

  turnsRef.current = turns;
  memoriesRef.current = memories;

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns, transcriptExpanded]);

  useEffect(() => {
    if (!voiceMenuOpen) return;
    const onDocDown = (e: MouseEvent) => {
      if (voiceMenuRef.current && !voiceMenuRef.current.contains(e.target as Node)) {
        setVoiceMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, [voiceMenuOpen]);

  useEffect(() => {
    if (!isOpen) return;
    document.body.style.overflow = 'hidden';
    setCallDucking(true);
    setTurns([]);
    setElapsedSec(0);
    setMuted(false);
    setSpeakerMuted(false);
    setNeedsAudioTap(false);
    setVoiceMenuOpen(false);
    setShowTextNudge(false);
    setTranscriptExpanded(false);
    setLiveSpeaker('idle');
    micLevelRef.current = 0;
    speakerLevelRef.current = 0;
    speakerStateRef.current = 'idle';

    const scheduleOrbUpdate = () => {
      if (orbRafRef.current !== null) return;
      orbRafRef.current = window.requestAnimationFrame(() => {
        orbRafRef.current = null;
        const skyLvl = speakerLevelRef.current;
        const micLvl = micLevelRef.current;
        const peak = Math.max(skyLvl, micLvl * 0.8);
        if (orbRef.current) {
          const scale = 1 + Math.min(0.24, peak * 0.32);
          orbRef.current.style.transform = `scale3d(${scale.toFixed(3)}, ${scale.toFixed(3)}, 1)`;
        }
        if (haloRef.current) {
          const haloScale = 1 + Math.min(0.36, peak * 0.5);
          haloRef.current.style.transform = `scale3d(${haloScale.toFixed(3)}, ${haloScale.toFixed(3)}, 1)`;
          haloRef.current.style.opacity = `${Math.min(0.82, 0.28 + peak * 0.82).toFixed(2)}`;
        }
        const nextSpeaker: 'idle' | 'user' | 'sky' =
          skyLvl > 0.06 ? 'sky' : micLvl > 0.08 ? 'user' : 'idle';
        if (nextSpeaker !== speakerStateRef.current) {
          speakerStateRef.current = nextSpeaker;
          setLiveSpeaker(nextSpeaker);
        }
      });
    };

    const memorySummary = skyMemoryService.buildMemorySummary(memoriesRef.current);

    const ctrl = new SkyLiveCallController({
      onStatusChange: (nextStatus, detail) => {
        setStatus(nextStatus);
        if (detail) setStatusDetail(detail);
      },
      onMicLevel: (lvl) => {
        micLevelRef.current = lvl;
        scheduleOrbUpdate();
      },
      onSpeakerLevel: (lvl) => {
        speakerLevelRef.current = lvl;
        scheduleOrbUpdate();
      },
      onAudioBlocked: (blocked) => {
        setNeedsAudioTap(blocked);
      },
      onTranscript: (speaker, delta) => {
        if (!delta) return;
        setTurns((prev) => {
          const last = prev[prev.length - 1];
          if (last && last.speaker === speaker) {
            return [...prev.slice(0, -1), { ...last, text: `${last.text}${delta}` }];
          }
          return [
            ...prev.slice(-24),
            {
              id: `${Date.now()}_${Math.random()}`,
              speaker,
              text: delta,
              timestamp: new Date().toISOString(),
            },
          ];
        });
      },
      onError: (msg) => {
        onNotifyError?.(msg);
      },
    });

    controllerRef.current = ctrl;
    void ctrl.start({
      mode,
      voiceName: voice,
      userName,
      memorySummary,
      roomContextSummary,
      personalSummary,
    });

    return () => {
      if (orbRafRef.current !== null) {
        window.cancelAnimationFrame(orbRafRef.current);
        orbRafRef.current = null;
      }
      document.body.style.overflow = '';
      setCallDucking(false);
      ctrl.stop();
      controllerRef.current = null;
    };
    // Reconnect cleanly when modal opens, voice changes, or user taps Retry
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, voice, retryNonce]);

  useEffect(() => {
    if (!isOpen || status !== 'connected') return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, status]);

  if (!isOpen) return null;

  const isOwner = (currentUser?.email || '').trim().toLowerCase() === ADMIN_OWNER_EMAIL;
  const isFriend = mode === 'friend';

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const handleToggleMode = (nextMode: SkyCallMode) => {
    if (nextMode === mode) return;
    triggerHaptic('selection');
    setMode(nextMode);
    controllerRef.current?.switchMode({
      mode: nextMode,
      userName,
      memorySummary: skyMemoryService.buildMemorySummary(memoriesRef.current),
      roomContextSummary,
      personalSummary,
    });
  };

  const handleHangUp = async () => {
    triggerHaptic('heavy');
    controllerRef.current?.stop();
    controllerRef.current = null;
    setCallDucking(false);

    const capturedTurns = [...turnsRef.current];
    const uid = currentUser?.uid;
    onClose();

    if (uid && capturedTurns.length >= 2) {
      const transcript = capturedTurns
        .map((t) => `${t.speaker === 'sky' ? 'Sky' : userName}: ${t.text}`)
        .join('\n');
      try {
        const savedCount = await skyMemoryService.extractAndSaveMemories({
          uid,
          transcript,
          mode,
          existingMemories: memoriesRef.current,
        });
        if (savedCount > 0) {
          onNotifySuccess?.(
            `Sky remembered ${savedCount} new thing${savedCount > 1 ? 's' : ''} from your call.`
          );
        }
      } catch {
        // non-blocking
      }
    }
  };

  const handleSendTextHint = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hintText.trim()) return;
    const msg = hintText.trim();
    setHintText('');
    setTurns((prev) => [
      ...prev.slice(-24),
      {
        id: `${Date.now()}_user`,
        speaker: 'user',
        text: msg,
        timestamp: new Date().toISOString(),
      },
    ]);
    controllerRef.current?.sendTextHint(msg);
  };

  const handleRetryCall = () => {
    triggerHaptic('medium');
    prewarmSkyLiveAudio();
    setStatus('connecting');
    setStatusDetail('Reconnecting voice line...');
    setRetryNonce((n) => n + 1);
  };

  const shortStatusLabel =
    status === 'connected'
      ? formatTimer(elapsedSec)
      : status === 'error'
      ? 'Call issue'
      : status === 'ended'
      ? 'Call ended'
      : statusDetail.length > 22
      ? 'Connecting...'
      : statusDetail;

  const liveActivityLabel =
    status === 'error' || status === 'ended'
      ? statusDetail
      : status !== 'connected'
      ? 'Setting up encrypted voice line...'
      : liveSpeaker === 'sky'
      ? 'Sky is speaking'
      : liveSpeaker === 'user'
      ? 'Listening to you'
      : 'Listening naturally · Speak anytime';

  const currentVoiceMeta = VOICE_OPTIONS.find((v) => v.id === voice) || VOICE_OPTIONS[0];
  const isWaveActive = status === 'connected' && liveSpeaker !== 'idle';

  const modal = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sky Full-Screen Voice Call"
      className="fixed inset-0 z-[220] h-[100dvh] w-screen bg-[#060912] text-white flex flex-col justify-between pt-[max(0.65rem,env(safe-area-inset-top))] pb-[max(0.65rem,env(safe-area-inset-bottom))] pl-[max(0.85rem,env(safe-area-inset-left))] pr-[max(0.85rem,env(safe-area-inset-right))] overflow-hidden select-none"
    >
      {/* Atmospheric Ratio-Safe Ambient Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-all duration-700"
        style={{
          background: isFriend
            ? 'radial-gradient(circle at 38% 36%, rgba(236,72,153,0.26) 0%, rgba(99,102,241,0.18) 38%, rgba(12,18,32,0.12) 70%, #05070D 100%)'
            : 'radial-gradient(circle at 38% 36%, rgba(16,185,129,0.25) 0%, rgba(14,165,233,0.17) 38%, rgba(12,18,32,0.12) 70%, #05070D 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-[18vmin] left-[22%] w-[62vmin] h-[62vmin] rounded-full blur-3xl opacity-30 transition-colors duration-700"
        style={{
          background: isFriend
            ? 'radial-gradient(circle, rgba(244,114,182,0.52) 0%, rgba(129,140,248,0.16) 55%, transparent 75%)'
            : 'radial-gradient(circle, rgba(52,211,153,0.48) 0%, rgba(56,189,248,0.16) 55%, transparent 75%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[24dvh] max-h-48 bg-gradient-to-t from-black/75 via-black/25 to-transparent"
      />

      {/* Minimal Floating Top Bar */}
      <header className="relative z-20 max-w-6xl w-full mx-auto flex items-center justify-between gap-2 shrink-0 min-h-[44px]">
        <div className="flex items-center gap-2 min-w-0">
          {status === 'connected' && (
            <span
              aria-hidden="true"
              className="w-2 h-2 rounded-full bg-emerald-400 shrink-0 shadow-[0_0_8px_rgba(52,211,153,0.85)]"
            />
          )}
          <span className="text-[13px] font-bold tracking-wide text-white/95 tabular-nums truncate">
            {shortStatusLabel}
          </span>
          <span className="hidden sm:inline text-white/35 text-xs">·</span>
          <span className="hidden sm:inline text-xs font-medium text-white/55 truncate">
            {isFriend ? 'Friend Mode' : 'Room & Khata Mode'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Voice Tone Popover Selector */}
          <div className="relative" ref={voiceMenuRef}>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setVoiceMenuOpen((v) => !v);
              }}
              className="min-h-[44px] px-3 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] backdrop-blur-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              aria-expanded={voiceMenuOpen}
              aria-label="Choose Sky voice tone"
            >
              <AudioLines className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              <span className="hidden min-[380px]:inline">{currentVoiceMeta.label}</span>
              <ChevronDown className="w-3 h-3 opacity-70 shrink-0" />
            </button>

            {voiceMenuOpen && (
              <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-[#0D1322]/95 border border-white/15 backdrop-blur-2xl shadow-[0_20px_50px_rgba(0,0,0,0.65)] p-1.5 space-y-0.5 z-50 animate-scale-up">
                <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Sky Voice Tone
                </p>
                {VOICE_OPTIONS.map((v) => {
                  const selected = voice === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic('selection');
                        prewarmSkyLiveAudio();
                        setVoice(v.id);
                        setVoiceMenuOpen(false);
                      }}
                      className={`w-full min-h-[42px] px-2.5 py-2 rounded-xl flex items-center justify-between text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-white/15 text-white'
                          : 'text-slate-300 hover:bg-white/[0.08] hover:text-white'
                      }`}
                    >
                      <div>
                        <p className="text-xs font-bold leading-tight">{v.label}</p>
                        <p className="text-[10.5px] text-slate-400">{v.tone}</p>
                      </div>
                      {selected && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              controllerRef.current?.stop();
              controllerRef.current = null;
              setCallDucking(false);
              onOpenMemoryVault();
            }}
            aria-label={`Open memory vault (${memories.length} memories)`}
            className="min-h-[44px] min-w-[44px] px-3 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] backdrop-blur-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap tabular-nums"
          >
            <Brain className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            <span>{memories.length}</span>
          </button>
        </div>
      </header>

      {/* Ratio-Adaptive Main Stage (Vertical stack on portrait, balanced 2-column split on landscape/desktop) */}
      <main className="relative z-10 max-w-6xl w-full mx-auto flex-1 min-h-0 py-[clamp(0.35rem,1.4dvh,1.25rem)] rk-call-stage">
        {/* Column 1: Mode Switch + Proportional Voice Orb + Identity + Live Waveform */}
        <section className="rk-call-orb-col">
          {/* Sleek Mode Segmented Switch */}
          <div className="inline-flex p-1 rounded-full bg-white/[0.07] border border-white/[0.12] backdrop-blur-xl shrink-0">
            <button
              type="button"
              onClick={() => handleToggleMode('friend')}
              className={`min-h-[38px] px-3.5 sm:px-4 rounded-full text-[11.5px] sm:text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                isFriend
                  ? 'bg-gradient-to-r from-pink-500 via-fuchsia-500 to-indigo-500 text-white shadow-[0_6px_20px_rgba(236,72,153,0.42)]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <HeartHandshake className="w-3.5 h-3.5 shrink-0" />
              <span>Close Friend</span>
            </button>
            <button
              type="button"
              onClick={() => handleToggleMode('room')}
              className={`min-h-[38px] px-3.5 sm:px-4 rounded-full text-[11.5px] sm:text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                !isFriend
                  ? 'bg-gradient-to-r from-emerald-500 to-sky-500 text-white shadow-[0_6px_20px_rgba(16,185,129,0.38)]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Home className="w-3.5 h-3.5 shrink-0" />
              <span>Room &amp; Khata</span>
            </button>
          </div>

          {/* Percentage-Scaled Liquid-Glass Reactive Orb */}
          <div className="relative flex items-center justify-center rk-call-orb-box shrink-0">
            {/* Reactive outer halo glow */}
            <div
              ref={haloRef}
              aria-hidden="true"
              className="absolute inset-[4%] rounded-full blur-2xl will-change-transform transition-opacity duration-150"
              style={{
                opacity: 0.34,
                background: isFriend
                  ? 'radial-gradient(circle, rgba(244,114,182,0.56) 0%, rgba(99,102,241,0.32) 48%, transparent 74%)'
                  : 'radial-gradient(circle, rgba(52,211,153,0.54) 0%, rgba(14,165,233,0.30) 48%, transparent 74%)',
              }}
            />

            {/* Sonar pulse ring only while connected */}
            {status === 'connected' && (
              <span
                aria-hidden="true"
                className={`absolute w-[74%] h-[74%] rounded-full border rk-orb-ring-pulse ${
                  isFriend ? 'border-pink-400/45' : 'border-emerald-400/45'
                }`}
              />
            )}

            {/* Proportional hairline orbiting rings */}
            <span
              aria-hidden="true"
              className="absolute w-[92%] h-[92%] rounded-full border border-white/[0.08] rk-orb-spin-slow"
              style={{
                boxShadow: isFriend
                  ? 'inset 0 1px 0 rgba(244,114,182,0.4)'
                  : 'inset 0 1px 0 rgba(52,211,153,0.4)',
              }}
            />
            <span
              aria-hidden="true"
              className="absolute w-[80%] h-[80%] rounded-full border border-dashed border-white/[0.11] rk-orb-spin-reverse"
            />

            {/* Core Liquid-Glass Orb (GPU scale3d via ref) */}
            <div
              ref={orbRef}
              className="relative w-[64%] h-[64%] rounded-full flex items-center justify-center will-change-transform transition-transform duration-75 ease-out overflow-hidden"
              style={{
                transform: 'scale3d(1, 1, 1)',
                background: isFriend
                  ? 'radial-gradient(circle at 30% 28%, #f9a8d4 0%, #ec4899 30%, #6366f1 68%, #0ea5e9 100%)'
                  : 'radial-gradient(circle at 30% 28%, #a7f3d0 0%, #10b981 36%, #0ea5e9 72%, #4338ca 100%)',
                boxShadow: isFriend
                  ? '0 0 64px rgba(236,72,153,0.48), inset 0 0 32px rgba(255,255,255,0.44), inset 0 -16px 30px rgba(15,23,42,0.34)'
                  : '0 0 64px rgba(16,185,129,0.46), inset 0 0 32px rgba(255,255,255,0.4), inset 0 -16px 30px rgba(15,23,42,0.34)',
              }}
            >
              <span
                aria-hidden="true"
                className="absolute top-[8%] inset-x-[20%] h-[28%] rounded-full bg-white/28 blur-md"
              />
              <Sparkles className="relative z-10 w-[34%] h-[34%] text-white drop-shadow-[0_4px_14px_rgba(255,255,255,0.45)]" />
            </div>
          </div>

          {/* Persona Heading + Subtle Waveform */}
          <div className="text-center space-y-1 shrink-0 px-2">
            <h2 className="text-[clamp(1.25rem,3.2vmin,1.9rem)] font-extrabold tracking-tight leading-tight">
              Sky
              <span className="font-medium text-white/60 text-[0.74em] ml-2">
                · {isFriend ? 'Best Friend' : 'Room Assistant'}
              </span>
            </h2>

            <div className="inline-flex items-center justify-center gap-2">
              <div className="inline-flex items-center gap-[3px] h-4" aria-hidden="true">
                {WAVE_BAR_HEIGHTS.map((ratio, idx) => (
                  <span
                    key={idx}
                    className={`w-[2.5px] rounded-full transition-colors ${
                      liveSpeaker === 'sky'
                        ? isFriend
                          ? 'bg-pink-300'
                          : 'bg-emerald-300'
                        : liveSpeaker === 'user'
                        ? 'bg-sky-300'
                        : 'bg-white/25'
                    } ${isWaveActive ? 'rk-sky-wave-bar' : ''}`}
                    style={{
                      height: `${Math.round(ratio * 14)}px`,
                      animationDelay: `${WAVE_BAR_DELAYS[idx]}s`,
                    }}
                  />
                ))}
              </div>
              <p
                className={`text-[clamp(0.75rem,1.8vmin,0.875rem)] font-medium transition-colors ${
                  status === 'error'
                    ? 'text-amber-300'
                    : liveSpeaker === 'sky'
                    ? isFriend
                      ? 'text-pink-300'
                      : 'text-emerald-300'
                    : liveSpeaker === 'user'
                    ? 'text-sky-300'
                    : 'text-white/65'
                }`}
              >
                {liveActivityLabel}
              </p>
            </div>
          </div>

          {needsAudioTap && status === 'connected' && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic('medium');
                void controllerRef.current?.resumeAudio();
              }}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 rounded-full bg-amber-400 text-slate-950 text-xs font-extrabold shadow-[0_10px_28px_rgba(251,191,36,0.42)] cursor-pointer active:scale-95 transition-transform shrink-0"
            >
              <Volume2 className="w-4 h-4" />
              <span>Tap to enable Sky&apos;s voice</span>
            </button>
          )}
        </section>

        {/* Column 2: Translucent Live Captions Panel & Optional Text Nudge */}
        <section className="rk-call-captions-col">
          <div
            data-expanded={transcriptExpanded ? 'true' : 'false'}
            className="rk-call-captions-card w-full rounded-3xl bg-white/[0.06] border border-white/[0.11] backdrop-blur-xl px-4 py-3 flex flex-col gap-2 overflow-hidden transition-all"
          >
            <div className="flex items-center justify-between gap-2 shrink-0">
              <span className="text-[11.5px] font-semibold tracking-tight text-white/60">
                Live captions
              </span>
              {turns.length > 2 && (
                <button
                  type="button"
                  onClick={() => setTranscriptExpanded((v) => !v)}
                  className="text-[11px] font-semibold text-white/70 hover:text-white inline-flex items-center gap-1 cursor-pointer min-h-[28px] px-1.5 rounded-lg"
                >
                  <span>{transcriptExpanded ? 'Less' : `All (${turns.length})`}</span>
                  {transcriptExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronUp className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-2 pr-0.5">
              {turns.length === 0 ? (
                status === 'error' || status === 'ended' ? (
                  <div className="py-1.5 space-y-2.5 text-center">
                    <p className="text-xs sm:text-[13px] text-amber-200 leading-relaxed">
                      {statusDetail}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={handleRetryCall}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition-colors cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Retry Call</span>
                      </button>
                      {isNativeOrBundledShell() && (
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic('medium');
                            void openExternalBrowserUrl(
                              `${getPreferredWebOrigin(isOwner)}/?open=sky-call`
                            );
                          }}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Open in Chrome</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="h-full flex items-center justify-center py-2 text-center">
                    <p className="text-xs sm:text-[13px] text-white/55 max-w-sm leading-relaxed">
                      {status === 'connected'
                        ? isFriend
                          ? 'Hindi, Hinglish, ya English me khul kar baat karo...'
                          : 'Balances, splits, groceries, ya room duties poochho...'
                        : 'Voice engine taiyaar ho raha hai...'}
                    </p>
                  </div>
                )
              ) : (
                <>
                  {turns.map((turn) => {
                    const isSky = turn.speaker === 'sky';
                    return (
                      <div
                        key={turn.id}
                        className={`rounded-2xl px-3 py-2 text-[13px] sm:text-sm leading-snug ${
                          isSky
                            ? 'bg-white/[0.08] text-white'
                            : 'bg-sky-500/[0.14] text-sky-100 ml-auto max-w-[92%]'
                        }`}
                      >
                        <span className="block text-[10.5px] font-semibold opacity-55 mb-0.5">
                          {isSky ? 'Sky' : userName}
                        </span>
                        <p className="font-medium break-words">{turn.text}</p>
                      </div>
                    );
                  })}
                  {(status === 'error' || status === 'ended') && (
                    <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={handleRetryCall}
                        className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Retry</span>
                      </button>
                      {isNativeOrBundledShell() && (
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic('medium');
                            void openExternalBrowserUrl(
                              `${getPreferredWebOrigin(isOwner)}/?open=sky-call`
                            );
                          }}
                          className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 rounded-full bg-emerald-500 text-slate-950 text-xs font-bold cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Chrome</span>
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
              <div ref={transcriptEndRef} />
            </div>
          </div>

          {/* Collapsible Silent Text Nudge Drawer */}
          {showTextNudge && (
            <form
              onSubmit={handleSendTextHint}
              className="w-full flex items-center gap-2 animate-slide-up shrink-0"
            >
              <input
                type="text"
                value={hintText}
                onChange={(e) => setHintText(e.target.value)}
                autoFocus
                disabled={status !== 'connected'}
                placeholder={
                  status === 'connected'
                    ? 'Type quietly during the call...'
                    : 'Connect call to type...'
                }
                className="flex-1 min-w-0 h-11 px-4 rounded-full bg-white/12 border border-white/20 text-xs sm:text-sm text-white placeholder-white/45 focus:outline-none focus:border-white/50 disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={!hintText.trim() || status !== 'connected'}
                aria-label="Send silent prompt"
                className="w-11 h-11 rounded-full bg-white text-slate-950 hover:bg-slate-200 disabled:opacity-35 flex items-center justify-center cursor-pointer shrink-0 transition-transform active:scale-90"
              >
                <Send className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowTextNudge(false)}
                aria-label="Close message box"
                className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white/75 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </form>
          )}
        </section>
      </main>

      {/* Ratio-Scaled Tactile Call Dock */}
      <footer className="relative z-20 max-w-md w-full mx-auto pt-1.5 flex items-center justify-center gap-3.5 sm:gap-5 shrink-0">
        <button
          type="button"
          onClick={() => {
            triggerHaptic('selection');
            const next = !muted;
            setMuted(next);
            controllerRef.current?.setMuted(next);
          }}
          aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
          className={`rk-call-dock-btn min-w-[48px] min-h-[48px] rounded-full border backdrop-blur-xl flex items-center justify-center transition-all active:scale-90 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
            muted
              ? 'bg-amber-400 border-amber-300 text-slate-950 shadow-[0_8px_24px_rgba(251,191,36,0.4)]'
              : 'bg-white/[0.11] border-white/[0.16] text-white hover:bg-white/[0.2]'
          }`}
        >
          {muted ? <MicOff className="w-5 h-5 sm:w-6 sm:h-6" /> : <Mic className="w-5 h-5 sm:w-6 sm:h-6" />}
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic('selection');
            setShowTextNudge((v) => !v);
          }}
          aria-label="Type silent message during call"
          className={`rk-call-dock-btn rounded-full border backdrop-blur-xl flex items-center justify-center transition-all active:scale-90 cursor-pointer shrink-0 ${
            showTextNudge
              ? 'bg-white border-white text-slate-950'
              : 'bg-white/[0.11] border-white/[0.16] text-white hover:bg-white/[0.2]'
          }`}
        >
          <MessageSquare className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic('selection');
            const next = !speakerMuted;
            setSpeakerMuted(next);
            controllerRef.current?.setSpeakerMuted(next);
          }}
          aria-label={speakerMuted ? 'Unmute speaker' : 'Mute speaker'}
          className={`rk-call-dock-btn rounded-full border backdrop-blur-xl flex items-center justify-center transition-all active:scale-90 cursor-pointer shrink-0 ${
            speakerMuted
              ? 'bg-amber-400 border-amber-300 text-slate-950 shadow-[0_8px_24px_rgba(251,191,36,0.4)]'
              : 'bg-white/[0.11] border-white/[0.16] text-white hover:bg-white/[0.2]'
          }`}
        >
          {speakerMuted ? (
            <VolumeX className="w-5 h-5 sm:w-6 sm:h-6" />
          ) : (
            <Volume2 className="w-5 h-5 sm:w-6 sm:h-6" />
          )}
        </button>

        <button
          type="button"
          onClick={handleHangUp}
          aria-label="End voice call"
          className="rk-call-dock-end min-w-[56px] min-h-[56px] rounded-full bg-rose-600 hover:bg-rose-500 text-white shadow-[0_14px_34px_rgba(225,29,72,0.52)] flex items-center justify-center transition-transform active:scale-90 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
        >
          <PhoneOff className="w-6 h-6 sm:w-7 sm:h-7" />
        </button>
      </footer>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
};
