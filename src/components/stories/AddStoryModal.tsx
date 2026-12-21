import React, { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { triggerHaptic } from '../../lib/haptics';
import { compressImageFile } from '../../lib/imageCompressor';
import { storyService } from '../../services/storyService';
import {
  generateVideoThumbnail,
  formatBytes,
  formatDuration,
} from '../../lib/videoStorage';
import {
  X,
  Camera,
  Video,
  Type,
  Upload,
  Send,
  Trash2,
  RefreshCw,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onNotifySuccess?: (msg: string) => void;
  onNotifyError?: (msg: string) => void;
}

const GRADIENT_PRESETS = [
  { id: 'sunset', name: 'Sunset', bg: 'linear-gradient(135deg, #f97316 0%, #ec4899 50%, #8b5cf6 100%)' },
  { id: 'midnight', name: 'Midnight', bg: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 50%, #312e81 100%)' },
  { id: 'neon', name: 'Neon', bg: 'linear-gradient(135deg, #06b6d4 0%, #3b82f6 50%, #9333ea 100%)' },
  { id: 'emerald', name: 'Emerald', bg: 'linear-gradient(135deg, #059669 0%, #10b981 50%, #064e3b 100%)' },
  { id: 'fire', name: 'Fire', bg: 'linear-gradient(135deg, #ef4444 0%, #f59e0b 50%, #b91c1c 100%)' },
  { id: 'cherry', name: 'Cherry', bg: 'linear-gradient(135deg, #831843 0%, #be185d 50%, #475569 100%)' },
];

const EMOJI_STICKERS = ['🍕', '☕', '🍜', '🧹', '🏠', '💸', '🩴', '🔥', '😂', '🎉', '🍺', '⚡'];

export const AddStoryModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onNotifySuccess,
  onNotifyError,
}) => {
  const { roomId } = useRoom();
  const { currentUser, userProfile } = useAuth();
  const { isDark } = useTheme();

  const [mode, setMode] = useState<'image' | 'video' | 'text'>('image');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [videoThumbnail, setVideoThumbnail] = useState<string>('');
  const [videoDuration, setVideoDuration] = useState<number>(0);
  const [caption, setCaption] = useState('');
  const [textContent, setTextContent] = useState('');
  const [selectedGradient, setSelectedGradient] = useState(GRADIENT_PRESETS[0]);
  const [selectedSticker, setSelectedSticker] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadStage, setUploadStage] = useState<string>('');
  const [uploadPercent, setUploadPercent] = useState<number>(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    triggerHaptic('light');
    if (mediaPreview && mediaPreview.startsWith('blob:')) {
      URL.revokeObjectURL(mediaPreview);
    }
    setSelectedFile(file);

    if (file.type.startsWith('image/')) {
      try {
        const compressed = await compressImageFile(file, 900, 1600, 0.78);
        setMediaPreview(compressed);
        setMode('image');
      } catch (err) {
        console.error('Image compression error:', err);
        const reader = new FileReader();
        reader.onload = (ev) => setMediaPreview(ev.target?.result as string);
        reader.readAsDataURL(file);
      }
    } else if (file.type.startsWith('video/')) {
      setMode('video');
      const objectUrl = URL.createObjectURL(file);
      setMediaPreview(objectUrl);

      try {
        const { thumbnailUrl, duration } = await generateVideoThumbnail(file);
        setVideoThumbnail(thumbnailUrl);
        setVideoDuration(duration);
      } catch (err) {
        console.warn('Video thumbnail warning:', err);
      }
    }
  };

  const handleSubmit = async () => {
    if (!roomId || !currentUser) return;
    if (mode === 'text' && !textContent.trim()) {
      if (onNotifyError) onNotifyError('Please enter some text for your status!');
      return;
    }
    if ((mode === 'image' || mode === 'video') && !mediaPreview) {
      if (onNotifyError) onNotifyError('Please select a photo or video first!');
      return;
    }

    triggerHaptic('medium');
    setUploading(true);
    setUploadStage('Starting upload...');
    setUploadPercent(5);

    try {
      const authorName = userProfile?.name || currentUser.displayName || 'Roommate';
      const authorPhotoURL = userProfile?.photoURL || currentUser.photoURL || '';

      await storyService.createStory(
        roomId,
        {
          authorUid: currentUser.uid,
          authorName,
          authorPhotoURL,
          mediaType: mode,
          mediaUrl: mode === 'image' ? (mediaPreview || '') : '',
          thumbnailUrl: mode === 'video' ? videoThumbnail : '',
          videoFile: mode === 'video' ? selectedFile : null,
          textBackground: mode === 'text' ? selectedGradient.bg : '',
          textContent: mode === 'text' ? (selectedSticker ? `${selectedSticker}\n${textContent}` : textContent) : '',
          caption: caption.trim(),
        },
        (stage, percent) => {
          setUploadStage(stage);
          setUploadPercent(percent);
        }
      );

      triggerHaptic('success');
      if (onNotifySuccess) onNotifySuccess('Status updated! Visible for 24h ✨');
      handleReset();
      onClose();
    } catch (err: any) {
      console.error('Post story error:', err);
      if (onNotifyError) onNotifyError('Failed to post status. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const handleReset = () => {
    if (mediaPreview && mediaPreview.startsWith('blob:')) {
      URL.revokeObjectURL(mediaPreview);
    }
    setSelectedFile(null);
    setMediaPreview(null);
    setVideoThumbnail('');
    setVideoDuration(0);
    setCaption('');
    setTextContent('');
    setSelectedSticker('');
    setUploadStage('');
    setUploadPercent(0);
    setMode('image');
  };

  const handleCloseModal = () => {
    if (uploading) return;
    triggerHaptic('light');
    handleReset();
    onClose();
  };

  const modalMarkup = (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[200] flex items-center justify-center p-2.5 sm:p-4 bg-black/85 backdrop-blur-md animate-fade-in select-none"
      onClick={handleCloseModal}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full max-w-sm max-h-[92dvh] sm:max-h-[88vh] rounded-[28px] border overflow-hidden shadow-2xl flex flex-col transition-all ${
          isDark
            ? 'bg-slate-900 border-white/10 text-white'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Pinned Header */}
        <div className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#34C782] via-emerald-500 to-[#007AFF] flex items-center justify-center text-white shadow-sm shrink-0">
              <Camera className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-sm sm:text-base leading-tight truncate">
                Add Status Story
              </h3>
              <p className="text-[10.5px] text-slate-400 truncate">
                Visible in Messenger &amp; Dashboard for 24h
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCloseModal}
            aria-label="Close status modal"
            className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-rose-500 flex items-center justify-center transition-all cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Pinned Tab Controls: Photo | Video | Text */}
        <div className="px-4 pt-2.5 pb-1.5 shrink-0">
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setMode('image');
              }}
              className={`py-2 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === 'image'
                  ? 'bg-gradient-to-r from-[#007AFF] to-[#34C782] text-white shadow'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Photo</span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setMode('video');
              }}
              className={`py-2 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === 'video'
                  ? 'bg-gradient-to-r from-[#007AFF] to-[#34C782] text-white shadow'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              <span>Video</span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setMode('text');
              }}
              className={`py-2 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === 'text'
                  ? 'bg-gradient-to-r from-[#007AFF] to-[#34C782] text-white shadow'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Type className="w-3.5 h-3.5" />
              <span>Text</span>
            </button>
          </div>
        </div>

        {/* Hidden File Inputs */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileSelect}
          className="hidden"
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileSelect}
          className="hidden"
        />
        <input
          ref={videoInputRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime,video/*"
          onChange={handleFileSelect}
          className="hidden"
        />

        {/* Scrollable Middle Area (never hides pinned Header or Footer) */}
        <div className="flex-1 min-h-0 px-4 py-2 overflow-y-auto space-y-2.5">
          {/* PHOTO OR VIDEO PREVIEW */}
          {(mode === 'image' || mode === 'video') && (
            <div className="space-y-2.5">
              {mediaPreview ? (
                <div className="space-y-2">
                  <div className="relative w-full h-[200px] sm:h-[245px] rounded-2xl overflow-hidden bg-black border border-white/15 shadow-inner">
                    {mode === 'image' ? (
                      <img
                        src={mediaPreview}
                        alt="Story preview"
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <video
                        src={mediaPreview}
                        autoPlay
                        loop
                        muted
                        playsInline
                        controls
                        className="w-full h-full object-contain"
                      />
                    )}

                    {/* Video size & duration info strip */}
                    {mode === 'video' && selectedFile && (
                      <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between px-2.5 py-1 rounded-xl bg-black/75 backdrop-blur-md text-[10.5px] text-white border border-white/15 pointer-events-none">
                        <div className="flex items-center gap-1.5 truncate">
                          <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0 animate-pulse" />
                          <span className="font-bold shrink-0">Video</span>
                          <span className="text-amber-300 font-mono font-bold shrink-0">
                            {formatBytes(selectedFile.size)}
                          </span>
                          {videoDuration > 0 && (
                            <span className="text-white/80 shrink-0">
                              · {formatDuration(videoDuration)}
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-emerald-300 font-bold shrink-0">
                          24h Status
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Always-Visible Replace / Remove Action Bar */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('light');
                        if (mode === 'image') {
                          fileInputRef.current?.click();
                        } else {
                          videoInputRef.current?.click();
                        }
                      }}
                      className={`flex-1 py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 ${
                        isDark
                          ? 'bg-white/[0.07] border-white/15 text-white hover:bg-white/[0.12]'
                          : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200'
                      }`}
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{mode === 'image' ? 'Change Photo' : 'Change Video'}</span>
                    </button>

                    {mode === 'image' && (
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('light');
                          cameraInputRef.current?.click();
                        }}
                        className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 ${
                          isDark
                            ? 'bg-white/[0.07] border-white/15 text-white hover:bg-white/[0.12]'
                            : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200'
                        }`}
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>Snap</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('light');
                        if (mediaPreview && mediaPreview.startsWith('blob:')) {
                          URL.revokeObjectURL(mediaPreview);
                        }
                        setMediaPreview(null);
                        setSelectedFile(null);
                        setVideoThumbnail('');
                        setVideoDuration(0);
                      }}
                      className="py-2 px-3 rounded-xl bg-rose-500/12 hover:bg-rose-500/20 text-rose-500 border border-rose-500/25 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  className={`w-full h-[205px] sm:h-[235px] rounded-2xl border-2 border-dashed flex flex-col items-center justify-center p-4 text-center transition-all ${
                    isDark
                      ? 'bg-slate-800/40 border-slate-700 text-slate-300'
                      : 'bg-slate-50 border-slate-300 text-slate-600'
                  }`}
                >
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-[#007AFF]/20 via-[#34C782]/20 to-emerald-500/20 text-[#007AFF] dark:text-[#3CD088] flex items-center justify-center mb-2.5">
                    {mode === 'image' ? <Camera className="w-6 h-6" /> : <Video className="w-6 h-6" />}
                  </div>
                  <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                    {mode === 'image' ? 'Add a Photo Status' : 'Select Short Video Clip'}
                  </span>
                  <span className="text-[11px] text-slate-400 mt-0.5 mb-3.5">
                    {mode === 'image' ? 'Pick from Gallery or Snap with Camera' : 'Short video clip · Auto expires in 24h'}
                  </span>

                  {mode === 'image' ? (
                    <div className="flex items-center gap-2.5 w-full max-w-[260px]">
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('light');
                          fileInputRef.current?.click();
                        }}
                        className="flex-1 py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#007AFF] to-[#0066DD] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer active:scale-95"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Gallery</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('light');
                          cameraInputRef.current?.click();
                        }}
                        className={`flex-1 py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 ${
                          isDark
                            ? 'bg-white/[0.08] border-white/15 text-white hover:bg-white/[0.12]'
                            : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-100'
                        }`}
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>Camera</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('light');
                        videoInputRef.current?.click();
                      }}
                      className="py-2.5 px-5 rounded-xl bg-gradient-to-r from-[#007AFF] to-[#34C782] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer active:scale-95"
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>Choose Video</span>
                    </button>
                  )}
                </div>
              )}

              {/* Caption Input */}
              <div>
                <input
                  type="text"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Add a caption... (e.g. Maggie night 🍜)"
                  maxLength={120}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs outline-none transition-all ${
                    isDark
                      ? 'bg-slate-800/80 border-slate-700 text-white placeholder-slate-500 focus:border-[#007AFF]'
                      : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:border-[#007AFF]'
                  }`}
                />
              </div>
            </div>
          )}

          {/* TEXT / MOOD STORY */}
          {mode === 'text' && (
            <div className="space-y-2.5">
              {/* Compact Live Card Preview */}
              <div
                className="w-full h-[155px] sm:h-[180px] rounded-2xl p-4 flex flex-col items-center justify-center text-center text-white relative shadow-lg overflow-hidden transition-all"
                style={{ background: selectedGradient.bg }}
              >
                {selectedSticker && (
                  <div className="text-3xl sm:text-4xl mb-1.5 animate-bounce drop-shadow">
                    {selectedSticker}
                  </div>
                )}
                <div className="text-base sm:text-lg font-black drop-shadow-md px-2 break-words max-w-full leading-tight">
                  {textContent || 'Type your status below...'}
                </div>
              </div>

              {/* Text Input */}
              <div>
                <textarea
                  value={textContent}
                  onChange={(e) => setTextContent(e.target.value)}
                  placeholder="Kya chal raha hai kamre me? Type here..."
                  maxLength={180}
                  rows={2}
                  className={`w-full p-3 rounded-xl border text-xs outline-none resize-none ${
                    isDark
                      ? 'bg-slate-800/80 border-slate-700 text-white placeholder-slate-500 focus:border-[#007AFF]'
                      : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:border-[#007AFF]'
                  }`}
                />
              </div>

              {/* Sticker Selector */}
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                  Sticker
                </span>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                  {EMOJI_STICKERS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => {
                        triggerHaptic('light');
                        setSelectedSticker(selectedSticker === emoji ? '' : emoji);
                      }}
                      className={`text-lg p-1.5 rounded-xl border transition-all cursor-pointer shrink-0 ${
                        selectedSticker === emoji
                          ? 'border-amber-400 bg-amber-400/20 scale-105'
                          : 'border-transparent hover:bg-slate-500/10'
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>

              {/* Gradient Theme Selector */}
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                  Background
                </span>
                <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {GRADIENT_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic('light');
                        setSelectedGradient(preset);
                      }}
                      className={`w-7 h-7 rounded-full border-2 transition-all cursor-pointer shrink-0 ${
                        selectedGradient.id === preset.id ? 'border-white scale-110 shadow-md ring-2 ring-[#007AFF]' : 'border-transparent'
                      }`}
                      style={{ background: preset.bg }}
                      title={preset.name}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Pinned Footer Actions — ALWAYS Visible */}
        <div
          className={`px-4 py-3 border-t shrink-0 space-y-2.5 ${
            isDark
              ? 'border-slate-800 bg-slate-900/95'
              : 'border-slate-200/80 bg-slate-50/90'
          }`}
        >
          {/* Upload Progress Bar if uploading */}
          {uploading && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-slate-600 dark:text-slate-300 truncate flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#34C782] animate-ping inline-block" />
                  {uploadStage || 'Uploading status...'}
                </span>
                <span className="text-[#007AFF] font-mono font-bold shrink-0">{uploadPercent}%</span>
              </div>
              <div className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#007AFF] to-[#34C782] transition-all duration-300 rounded-full"
                  style={{ width: `${uploadPercent}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2.5">
            <button
              type="button"
              disabled={uploading}
              onClick={handleReset}
              className={`px-3.5 py-2.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer disabled:opacity-40 ${
                isDark
                  ? 'border-white/10 text-slate-300 hover:bg-white/[0.06]'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              Clear
            </button>

            <button
              type="button"
              disabled={uploading}
              onClick={handleSubmit}
              className={`flex-1 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-black text-white shadow-lg flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-95 ${
                uploading
                  ? 'bg-slate-700 opacity-80 cursor-not-allowed'
                  : 'bg-gradient-to-r from-[#007AFF] to-[#34C782] hover:brightness-105 shadow-[#007AFF]/25'
              }`}
            >
              {uploading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>{uploadStage ? uploadStage.replace(/\.\.\..*$/, '...') : 'Posting...'}</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>Post Status 🚀</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalMarkup, document.body) : modalMarkup;
};
