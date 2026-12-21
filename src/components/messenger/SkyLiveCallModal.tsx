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
import { ADMIN_OWNER_EMAIL, getPreferredWebOrigin, isNativeOrBundledShell } from '../../services/apiBase';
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

  const controllerRef = useRef<SkyLiveCallController | null>(null);
  const turnsRef = useRef<SkyLiveTranscriptTurn[]>([]);
  const memoriesRef = useRef<AiMemoryItem[]>(memories);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const orbRef = useRef<HTMLDivElement | null>(null);
  const micLevelRef = useRef(0);
  const speakerLevelRef = useRef(0);
  const orbRafRef = useRef<number | null>(null);

  turnsRef.current = turns;
  memoriesRef.current = memories;

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns]);

  useEffect(() => {
    if (!isOpen) return;
    document.body.style.overflow = 'hidden';
    setCallDucking(true);
    setTurns([]);
    setElapsedSec(0);
    setMuted(false);
    setSpeakerMuted(false);
    setNeedsAudioTap(false);
    micLevelRef.current = 0;
    speakerLevelRef.current = 0;

    const scheduleOrbUpdate = () => {
      if (orbRafRef.current !== null) return;
      orbRafRef.current = window.requestAnimationFrame(() => {
        orbRafRef.current = null;
        if (!orbRef.current) return;
        const scale =
          1 + Math.min(0.28, Math.max(speakerLevelRef.current, micLevelRef.current * 0.7) * 0.35);
        orbRef.current.style.transform = `scale3d(${scale.toFixed(3)}, ${scale.toFixed(3)}, 1)`;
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
            return [
              ...prev.slice(0, -1),
              { ...last, text: `${last.text}${delta}` },
            ];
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

  const shortStatusLabel =
    status === 'connected'
      ? formatTimer(elapsedSec)
      : status === 'error'
      ? 'Call issue'
      : status === 'ended'
      ? 'Call ended'
      : statusDetail.length > 26
      ? 'Connecting...'
      : statusDetail;

  const handleRetryCall = () => {
    triggerHaptic('medium');
    prewarmSkyLiveAudio();
    setStatus('connecting');
    setStatusDetail('Reconnecting voice line...');
    setRetryNonce((n) => n + 1);
  };

  const modal = (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[220] h-[100dvh] bg-[#060D12]/97 backdrop-blur-md text-white flex flex-col justify-between pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:p-6 overflow-hidden"
    >
      {/* Ambient Background Aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          background:
            mode === 'friend'
              ? 'radial-gradient(circle at 50% 35%, rgba(236,72,153,0.32), rgba(56,189,248,0.18) 45%, transparent 72%)'
              : 'radial-gradient(circle at 50% 35%, rgba(52,199,130,0.32), rgba(14,165,233,0.18) 45%, transparent 72%)',
        }}
      />

      {/* Top Header */}
      <div className="relative z-10 max-w-xl w-full mx-auto flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-white/10 border border-white/15 backdrop-blur-md tabular-nums max-w-[190px]">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                status === 'connected'
                  ? 'bg-emerald-400 animate-pulse'
                  : status === 'error'
                  ? 'bg-rose-400'
                  : 'bg-amber-400 animate-pulse'
              }`}
            />
            <span className="truncate">{shortStatusLabel}</span>
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              controllerRef.current?.stop();
              controllerRef.current = null;
              setCallDucking(false);
              onOpenMemoryVault();
            }}
            className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Brain className="w-3.5 h-3.5 text-emerald-300" />
            <span>Memories ({memories.length})</span>
          </button>
        </div>
      </div>

      {/* Mode Switcher + Voice Selector + Reactive Orb */}
      <div className="relative z-10 max-w-xl w-full mx-auto flex-1 min-h-0 flex flex-col items-center justify-center gap-4 py-3">
        {/* Room vs Close Friend Mode Toggle */}
        <div className="inline-flex p-1 rounded-2xl bg-white/10 border border-white/15 backdrop-blur-md">
          <button
            type="button"
            onClick={() => handleToggleMode('friend')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              mode === 'friend'
                ? 'bg-gradient-to-r from-pink-500 to-indigo-500 text-white shadow-md'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <HeartHandshake className="w-3.5 h-3.5" />
            <span>Close Friend</span>
          </button>
          <button
            type="button"
            onClick={() => handleToggleMode('room')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              mode === 'room'
                ? 'bg-gradient-to-r from-emerald-500 to-sky-500 text-white shadow-md'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Home className="w-3.5 h-3.5" />
            <span>Room &amp; Khata</span>
          </button>
        </div>

        {/* Animated Speaking Orb (GPU-only transform via ref, zero React re-renders per audio frame) */}
        <div className="relative flex items-center justify-center my-2">
          <div
            ref={orbRef}
            className="w-36 h-36 sm:w-44 sm:h-44 rounded-full flex items-center justify-center relative will-change-transform transition-transform duration-75 ease-out"
            style={{
              transform: 'scale3d(1, 1, 1)',
              background:
                mode === 'friend'
                  ? 'radial-gradient(circle at 32% 30%, #f472b6 0%, #6366f1 55%, #0ea5e9 100%)'
                  : 'radial-gradient(circle at 32% 30%, #34d399 0%, #0ea5e9 60%, #4f46e5 100%)',
              boxShadow:
                mode === 'friend'
                  ? '0 0 60px rgba(236,72,153,0.48), inset 0 0 28px rgba(255,255,255,0.4)'
                  : '0 0 60px rgba(52,211,153,0.45), inset 0 0 28px rgba(255,255,255,0.4)',
            }}
          >
            <Sparkles className="w-12 h-12 text-white/95 drop-shadow" />
          </div>
        </div>

        {needsAudioTap && status === 'connected' && (
          <button
            type="button"
            onClick={() => {
              triggerHaptic('medium');
              void controllerRef.current?.resumeAudio();
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-amber-400 text-slate-950 text-xs font-extrabold shadow-lg cursor-pointer"
          >
            <Volume2 className="w-4 h-4" />
            <span>Tap to enable Sky&apos;s voice</span>
          </button>
        )}

        <div className="text-center">
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
            {mode === 'friend' ? 'Sky · Best Friend Line' : 'Sky · Roommate Assistant'}
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            {mode === 'friend'
              ? 'Talk freely in Hindi, Hinglish, or English about life, relationships, or anything'
              : 'Ask live about balances, who owes whom, groceries, bills, or duties'}
          </p>
        </div>

        {/* Voice Tone Selector */}
        <div className="relative w-full -mx-4 px-4 overflow-x-auto no-scrollbar snap-x snap-mandatory [mask-image:linear-gradient(to_right,transparent,black_14px,black_calc(100%-24px),transparent)]">
          <div className="flex items-center gap-1.5 w-max pr-6">
            {VOICE_OPTIONS.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  prewarmSkyLiveAudio();
                  setVoice(v.id);
                }}
                className={`snap-start px-2.5 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  voice === v.id
                    ? 'bg-white text-slate-900 border-white'
                    : 'bg-white/5 text-slate-300 border-white/15 hover:bg-white/10'
                }`}
              >
                {v.label} · {v.tone}
              </button>
            ))}
          </div>
        </div>

        {/* Live Rolling Subtitles Box */}
        <div className="w-full flex-1 min-h-[110px] max-h-[190px] overflow-y-auto rounded-2xl bg-white/[0.06] border border-white/10 p-3 space-y-2 backdrop-blur-md">
          {turns.length === 0 ? (
            status === 'error' || status === 'ended' ? (
              <div className="py-4 px-2 text-center space-y-3">
                <p className="text-xs text-amber-200 leading-relaxed">{statusDetail}</p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleRetryCall}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry Call</span>
                  </button>
                  {isNativeOrBundledShell() && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('medium');
                        void openExternalBrowserUrl(`${getPreferredWebOrigin(isOwner)}/?open=sky-call`);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open in Chrome</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-400 text-center py-6">
                {status === 'connected'
                  ? 'Just start speaking naturally... Sky is listening and can be interrupted anytime.'
                  : 'Setting up encrypted voice line with Sky...'}
              </p>
            )
          ) : (
            <>
              {turns.map((turn) => (
                <div
                  key={turn.id}
                  className={`text-xs leading-relaxed ${
                    turn.speaker === 'sky' ? 'text-emerald-200' : 'text-sky-200'
                  }`}
                >
                  <strong className="mr-1.5">
                    {turn.speaker === 'sky' ? 'Sky:' : `${userName}:`}
                  </strong>
                  <span>{turn.text}</span>
                </div>
              ))}
              {(status === 'error' || status === 'ended') && (
                <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] text-amber-200 leading-snug flex-1 min-w-[160px]">{statusDetail}</p>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleRetryCall}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Retry</span>
                    </button>
                    {isNativeOrBundledShell() && (
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('medium');
                          void openExternalBrowserUrl(`${getPreferredWebOrigin(isOwner)}/?open=sky-call`);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Chrome</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
          <div ref={transcriptEndRef} />
        </div>

        {/* Silent Text Nudge Bar (handy in noisy places) */}
        <form onSubmit={handleSendTextHint} className="w-full flex items-center gap-2">
          <input
            type="text"
            value={hintText}
            onChange={(e) => setHintText(e.target.value)}
            disabled={status !== 'connected'}
            placeholder={
              status === 'connected'
                ? 'Or type quietly during the call...'
                : 'Connect call to send a message...'
            }
            className="flex-1 px-3.5 py-2.5 rounded-2xl bg-white/10 border border-white/15 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed"
          />
          <button
            type="submit"
            disabled={!hintText.trim() || status !== 'connected'}
            aria-label="Send silent prompt"
            className="w-10 h-10 rounded-2xl bg-white/15 hover:bg-white/25 disabled:opacity-40 flex items-center justify-center cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>

      {/* Bottom Call Dock */}
      <div className="relative z-10 max-w-md w-full mx-auto pb-[max(0.5rem,env(safe-area-inset-bottom))] flex items-center justify-center gap-5">
        <button
          type="button"
          onClick={() => {
            triggerHaptic('selection');
            const next = !muted;
            setMuted(next);
            controllerRef.current?.setMuted(next);
          }}
          aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
          className={`w-14 h-14 rounded-full border flex items-center justify-center transition-all cursor-pointer ${
            muted
              ? 'bg-amber-500/25 border-amber-400 text-amber-300'
              : 'bg-white/12 border-white/20 text-white hover:bg-white/20'
          }`}
        >
          {muted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
        </button>

        <button
          type="button"
          onClick={handleHangUp}
          aria-label="End voice call"
          className="w-16 h-16 rounded-full bg-rose-600 hover:bg-rose-500 text-white shadow-[0_12px_30px_rgba(225,29,72,0.5)] flex items-center justify-center transition-transform active:scale-92 cursor-pointer"
        >
          <PhoneOff className="w-7 h-7" />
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
          className={`w-14 h-14 rounded-full border flex items-center justify-center transition-all cursor-pointer ${
            speakerMuted
              ? 'bg-amber-500/25 border-amber-400 text-amber-300'
              : 'bg-white/12 border-white/20 text-white hover:bg-white/20'
          }`}
        >
          {speakerMuted ? <VolumeX className="w-6 h-6" /> : <Volume2 className="w-6 h-6" />}
        </button>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
};
