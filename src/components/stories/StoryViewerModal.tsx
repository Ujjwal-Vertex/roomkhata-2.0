import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { triggerHaptic } from '../../lib/haptics';
import { storyService, filterActiveStories } from '../../services/storyService';
import { messengerService, getDmThreadId } from '../../services/messengerService';
import { RoomStory, StoryReaction, StoryComment } from '../../types';
import { MemberAvatar } from '../common/MemberAvatar';
import { formatBytes } from '../../lib/videoStorage';
import {
  X,
  Heart,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Volume2,
  VolumeX,
  Smile,
  Eye,
  MessageCircle,
  Send,
  Clock,
  CheckCircle2,
  Share2,
  Sparkles,
  Film,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  stories: RoomStory[];
  initialStoryId?: string;
  onNotifySuccess?: (msg: string) => void;
  onNotifyError?: (msg: string) => void;
}

const QUICK_REACTIONS = ['❤️', '🔥', '😂', '👏', '☕', '🩴'];
const COMMENT_EMOJIS = ['❤️', '🔥', '😂', '👏', '☕', '💯', '🙌', '😍'];

export const StoryViewerModal: React.FC<Props> = ({
  isOpen,
  onClose,
  stories,
  initialStoryId,
  onNotifySuccess,
  onNotifyError,
}) => {
  const { roomId, members, isAdmin } = useRoom();
  const { currentUser, userProfile } = useAuth();

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [floatingHearts, setFloatingHearts] = useState<Array<{ id: number; x: number; y: number }>>([]);
  const [activeReactionAnimation, setActiveReactionAnimation] = useState<string | null>(null);

  // Drawers state
  const [isViewerDrawerOpen, setIsViewerDrawerOpen] = useState(false);
  const [isCommentsDrawerOpen, setIsCommentsDrawerOpen] = useState(false);
  const [viewerTab, setViewerTab] = useState<'viewed' | 'unviewed'>('viewed');
  const [commentInput, setCommentInput] = useState('');
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [confirmDeleteStory, setConfirmDeleteStory] = useState(false);

  // Video Streaming & Chunk Assembly state
  const [videoBlobUrl, setVideoBlobUrl] = useState<string>('');
  const [isVideoLoading, setIsVideoLoading] = useState<boolean>(false);
  const [videoLoadProgress, setVideoLoadProgress] = useState<number>(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const commentInputRef = useRef<HTMLInputElement | null>(null);
  const lastTapRef = useRef<number>(0);
  const SLIDE_DURATION_MS = 5000;

  const activeStories = React.useMemo(() => filterActiveStories(stories), [stories]);

  // Set initial story index
  useEffect(() => {
    if (initialStoryId && activeStories.length > 0) {
      const idx = activeStories.findIndex((s) => s.id === initialStoryId);
      if (idx !== -1) setCurrentIndex(idx);
    } else {
      setCurrentIndex(0);
    }
    // Close drawers when opening modal or story change
    setIsViewerDrawerOpen(false);
    setIsCommentsDrawerOpen(false);
    setConfirmDeleteStory(false);
  }, [initialStoryId, isOpen]);

  const currentStory = activeStories[currentIndex];

  // Load video media (assemble chunks if stored across Firestore subcollection)
  useEffect(() => {
    if (!isOpen || !currentStory || currentStory.mediaType !== 'video') {
      setVideoBlobUrl('');
      setIsVideoLoading(false);
      setVideoLoadProgress(0);
      return;
    }

    let isMounted = true;

    if (currentStory.hasChunks) {
      setIsVideoLoading(true);
      setVideoLoadProgress(10);

      storyService
        .loadStoryVideo(roomId || '', currentStory, (pct) => {
          if (isMounted) setVideoLoadProgress(pct);
        })
        .then((url) => {
          if (isMounted) {
            setVideoBlobUrl(url);
            setIsVideoLoading(false);
            setVideoLoadProgress(100);
          }
        })
        .catch((err) => {
          console.error('Failed to load video chunks:', err);
          if (isMounted) {
            setVideoBlobUrl(currentStory.mediaUrl || currentStory.thumbnailUrl || '');
            setIsVideoLoading(false);
          }
        });
    } else {
      setVideoBlobUrl(currentStory.mediaUrl || '');
      setIsVideoLoading(false);
      setVideoLoadProgress(100);
    }

    return () => {
      isMounted = false;
    };
  }, [isOpen, currentStory?.id, currentStory?.hasChunks, roomId]);

  // Pause video if drawers are open
  useEffect(() => {
    if (!videoRef.current) return;
    if (isViewerDrawerOpen || isCommentsDrawerOpen || isPaused || isVideoLoading) {
      videoRef.current.pause();
    } else {
      videoRef.current.play().catch(() => {});
    }
  }, [isViewerDrawerOpen, isCommentsDrawerOpen, isPaused, isVideoLoading, videoBlobUrl]);

  // Mark story as viewed by current user
  useEffect(() => {
    if (isOpen && currentStory && roomId && currentUser) {
      storyService.markViewed(roomId, currentStory.id, currentUser.uid);
    }
  }, [isOpen, currentStory?.id, roomId, currentUser]);

  // Story Auto-Advance Timer (paused if drawers open or user touching or video loading)
  useEffect(() => {
    if (!isOpen || isPaused || isViewerDrawerOpen || isCommentsDrawerOpen || !currentStory || isVideoLoading) {
      return;
    }

    let duration = SLIDE_DURATION_MS;
    if (currentStory.mediaType === 'video' && videoRef.current && !isNaN(videoRef.current.duration)) {
      duration = Math.max(videoRef.current.duration * 1000, 3000);
    }

    const timer = setTimeout(() => {
      handleNext();
    }, duration);

    return () => clearTimeout(timer);
  }, [isOpen, currentIndex, isPaused, isViewerDrawerOpen, isCommentsDrawerOpen, isVideoLoading, currentStory?.id]);

  if (!isOpen || !currentStory) return null;

  const isLikedByMe = currentUser ? currentStory.likes?.includes(currentUser.uid) : false;
  const isAuthor = currentUser?.uid === currentStory.authorUid;
  const canDelete = isAuthor || isAdmin;

  // Viewed by & Unseen calculation
  const viewedUids = currentStory.viewedBy || [];
  const seenCount = viewedUids.length;
  const commentsList = currentStory.comments || [];

  // Group members into viewed vs not viewed
  const viewedMembers = members.filter((m) => viewedUids.includes(m.uid));
  const unseenMembers = members.filter((m) => !viewedUids.includes(m.uid));

  // Time left in 24 hours expiry
  const getTimeLeftString = () => {
    try {
      const expiresAtMs = currentStory.expiresAt
        ? new Date(currentStory.expiresAt).getTime()
        : new Date(currentStory.createdAt).getTime() + 24 * 60 * 60 * 1000;
      const msRemaining = expiresAtMs - Date.now();
      if (msRemaining <= 0) return 'Expired';
      const hours = Math.floor(msRemaining / (1000 * 60 * 60));
      const mins = Math.floor((msRemaining % (1000 * 60 * 60)) / (1000 * 60));
      if (hours > 0) return `${hours}h ${mins}m left`;
      return `${mins}m left`;
    } catch {
      return '24h';
    }
  };

  const handleNext = () => {
    triggerHaptic('light');
    setIsViewerDrawerOpen(false);
    setIsCommentsDrawerOpen(false);
    if (currentIndex < activeStories.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      onClose(); // Finished all stories
    }
  };

  const handlePrev = () => {
    triggerHaptic('light');
    setIsViewerDrawerOpen(false);
    setIsCommentsDrawerOpen(false);
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
    }
  };

  const handleToggleLike = async () => {
    if (!roomId || !currentUser) return;
    triggerHaptic('medium');

    // Trigger floating heart effect
    triggerFloatingHeart(window.innerWidth / 2, window.innerHeight / 2);

    try {
      await storyService.toggleLike(roomId, currentStory.id, currentUser.uid);
    } catch (err) {
      console.error('Like toggle error:', err);
    }
  };

  // Double-tap on screen to like
  const handleScreenDoubleTap = (e: React.MouseEvent | React.TouchEvent) => {
    if (isViewerDrawerOpen || isCommentsDrawerOpen) return;
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      // Double tap detected!
      triggerHaptic('success');
      let clientX = window.innerWidth / 2;
      let clientY = window.innerHeight / 2;
      if ('clientX' in e) {
        clientX = e.clientX;
        clientY = e.clientY;
      }
      triggerFloatingHeart(clientX, clientY);
      if (!isLikedByMe && roomId && currentUser) {
        storyService.toggleLike(roomId, currentStory.id, currentUser.uid);
      }
    }
    lastTapRef.current = now;
  };

  const triggerFloatingHeart = (x: number, y: number) => {
    const newId = Date.now() + Math.random();
    setFloatingHearts((prev) => [...prev, { id: newId, x, y }]);
    setTimeout(() => {
      setFloatingHearts((prev) => prev.filter((h) => h.id !== newId));
    }, 1200);
  };

  const handleSendReaction = async (emoji: string) => {
    if (!roomId || !currentUser) return;
    triggerHaptic('medium');
    setActiveReactionAnimation(emoji);
    setTimeout(() => setActiveReactionAnimation(null), 1200);

    const userName = userProfile?.name || currentUser.displayName || 'Roommate';
    try {
      await storyService.addReaction(roomId, currentStory.id, {
        uid: currentUser.uid,
        userName,
        emoji,
        createdAt: new Date().toISOString(),
      });
      if (currentStory.authorUid !== currentUser.uid) {
        const dmThreadId = getDmThreadId(currentUser.uid, currentStory.authorUid);
        messengerService
          .sendTextMessage(roomId, {
            threadId: dmThreadId,
            senderUid: currentUser.uid,
            senderName: userName,
            senderPhotoURL: userProfile?.photoURL || currentUser.photoURL || undefined,
            text: `Reacted ${emoji} to your story`,
          })
          .catch(() => {});
      }
      if (onNotifySuccess) onNotifySuccess(`Sent ${emoji} reaction to ${currentStory.authorName}!`);
    } catch (err) {
      console.error('Reaction error:', err);
    }
  };

  const handlePostComment = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!roomId || !currentUser || !commentInput.trim() || isSubmittingComment) return;

    const text = commentInput.trim();
    setIsSubmittingComment(true);
    triggerHaptic('medium');

    const authorName = userProfile?.name || currentUser.displayName || 'Roommate';
    const authorPhotoURL = userProfile?.photoURL || currentUser.photoURL || undefined;

    try {
      await storyService.addComment(roomId, currentStory.id, {
        authorUid: currentUser.uid,
        authorName,
        authorPhotoURL,
        text,
      });
      setCommentInput('');
      triggerHaptic('success');
      if (onNotifySuccess) onNotifySuccess('Comment posted!');
    } catch (err) {
      console.error('Post comment error:', err);
      if (onNotifyError) onNotifyError('Failed to post comment.');
    } finally {
      setIsSubmittingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!roomId || !currentStory) return;
    triggerHaptic('medium');
    try {
      await storyService.deleteComment(roomId, currentStory.id, commentId);
      if (onNotifySuccess) onNotifySuccess('Comment deleted.');
    } catch (err) {
      console.error('Delete comment error:', err);
      if (onNotifyError) onNotifyError('Failed to delete comment.');
    }
  };

  const handleDeleteStory = async () => {
    if (!roomId || !currentStory) return;
    triggerHaptic('medium');
    setConfirmDeleteStory(false);
    setIsPaused(false);

    try {
      await storyService.deleteStory(roomId, currentStory.id);
      if (onNotifySuccess) onNotifySuccess('Story deleted.');
      if (stories.length <= 1) {
        onClose();
      } else {
        handleNext();
      }
    } catch {
      if (onNotifyError) onNotifyError('Failed to delete story.');
    }
  };

  const formatTimeAgo = (iso: string) => {
    try {
      const diffMin = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
      if (diffMin < 1) return 'Just now';
      if (diffMin < 60) return `${diffMin}m ago`;
      const diffHours = Math.round(diffMin / 60);
      if (diffHours < 24) return `${diffHours}h ago`;
      return 'Yesterday';
    } catch {
      return '';
    }
  };

  const modalMarkup = (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[200] flex items-center justify-center p-2 sm:p-4 bg-black/95 backdrop-blur-xl animate-fade-in select-none"
    >
      {/* Floating Animated Hearts */}
      {floatingHearts.map((h) => (
        <div
          key={h.id}
          className="fixed pointer-events-none z-50 text-6xl animate-ping"
          style={{
            left: `${h.x - 24}px`,
            top: `${h.y - 24}px`,
          }}
        >
          ❤️
        </div>
      ))}

      {/* Floating Big Emoji Reaction Animation */}
      {activeReactionAnimation && (
        <div className="fixed inset-0 pointer-events-none z-50 flex items-center justify-center">
          <div className="text-8xl animate-bounce drop-shadow-2xl">
            {activeReactionAnimation}
          </div>
        </div>
      )}

      {/* Story Stage */}
      <div
        className="relative w-full max-w-sm h-[92dvh] max-h-[780px] rounded-[32px] overflow-hidden shadow-2xl flex flex-col justify-between bg-black border border-white/10 text-white"
        onMouseDown={() => {
          if (!isViewerDrawerOpen && !isCommentsDrawerOpen) setIsPaused(true);
        }}
        onMouseUp={() => setIsPaused(false)}
        onTouchStart={() => {
          if (!isViewerDrawerOpen && !isCommentsDrawerOpen) setIsPaused(true);
        }}
        onTouchEnd={() => setIsPaused(false)}
        onClick={handleScreenDoubleTap}
      >
        {/* Top Segmented Story Progress Bars */}
        <div className="relative z-30 p-3 pt-3.5 space-y-2 bg-gradient-to-b from-black/85 via-black/50 to-transparent">
          <div className="flex items-center gap-1.5 w-full">
            {activeStories.map((st, idx) => (
              <div
                key={st.id}
                className="h-1 flex-1 rounded-full bg-white/25 overflow-hidden cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  triggerHaptic('light');
                  setIsViewerDrawerOpen(false);
                  setIsCommentsDrawerOpen(false);
                  setCurrentIndex(idx);
                }}
              >
                <div
                  className={`h-full bg-white rounded-full transition-all duration-200 ${
                    idx < currentIndex
                      ? 'w-full'
                      : idx === currentIndex
                      ? 'w-full animate-[progress_5s_linear]'
                      : 'w-0'
                  }`}
                />
              </div>
            ))}
          </div>

          {/* Author Header & Expiry Info */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-0.5 rounded-full bg-gradient-to-tr from-amber-400 via-rose-500 to-purple-600">
                <MemberAvatar
                  name={currentStory.authorName}
                  photoURL={currentStory.authorPhotoURL}
                  size="sm"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-extrabold text-xs sm:text-sm text-white truncate drop-shadow">
                    {currentStory.authorName}
                  </span>
                  {isAuthor && (
                    <span className="text-[9px] px-1.5 py-0.2 rounded-full font-bold bg-white/20 text-white">
                      You
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-[10px] text-white/75 drop-shadow flex-wrap">
                  <span>{formatTimeAgo(currentStory.createdAt)}</span>
                  <span>•</span>
                  <span className="flex items-center gap-0.5 font-medium text-amber-300">
                    <Clock className="w-2.5 h-2.5" />
                    <span>{getTimeLeftString()}</span>
                  </span>
                  {currentStory.mediaType === 'video' && currentStory.fileSize && currentStory.fileSize > 0 && (
                    <>
                      <span>•</span>
                      <span className="flex items-center gap-1 font-semibold text-emerald-300 bg-black/40 px-1.5 py-0.2 rounded-md border border-white/10">
                        <Film className="w-2.5 h-2.5" />
                        <span>{formatBytes(currentStory.fileSize)}</span>
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {currentStory.mediaType === 'video' && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsMuted(!isMuted);
                  }}
                  className="w-8 h-8 rounded-full bg-black/40 hover:bg-black/60 flex items-center justify-center transition-all cursor-pointer"
                  title={isMuted ? 'Unmute' : 'Mute'}
                >
                  {isMuted ? <VolumeX className="w-4 h-4 text-white" /> : <Volume2 className="w-4 h-4 text-white" />}
                </button>
              )}

              {canDelete && (
                confirmDeleteStory ? (
                  <div
                    className="flex items-center gap-1 bg-black/75 rounded-full px-1.5 py-1 border border-rose-500/40"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => handleDeleteStory()}
                      className="px-2 py-0.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteStory(false);
                        setIsPaused(false);
                      }}
                      className="px-2 py-0.5 rounded-full text-white/80 hover:text-white text-[11px] font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsPaused(true);
                      setConfirmDeleteStory(true);
                    }}
                    className="w-8 h-8 rounded-full bg-black/40 hover:bg-rose-900/60 text-white/80 hover:text-rose-400 flex items-center justify-center transition-all cursor-pointer"
                    title="Delete story"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  triggerHaptic('light');
                  onClose();
                }}
                className="w-8 h-8 rounded-full bg-black/40 hover:bg-black/60 flex items-center justify-center transition-all cursor-pointer"
                title="Close"
              >
                <X className="w-4 h-4 text-white" />
              </button>
            </div>
          </div>
        </div>

        {/* Media Canvas Viewport */}
        <div className="absolute inset-0 z-10 flex items-center justify-center overflow-hidden">
          {currentStory.mediaType === 'image' && (
            <img
              src={currentStory.mediaUrl}
              alt="Story"
              className="w-full h-full object-cover"
            />
          )}

          {currentStory.mediaType === 'video' && (
            <div className="relative w-full h-full flex items-center justify-center bg-black">
              {/* Poster frame / Thumbnail */}
              {(currentStory.thumbnailUrl || !videoBlobUrl) && (
                <img
                  src={currentStory.thumbnailUrl || currentStory.mediaUrl || ''}
                  alt="Video frame"
                  className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
                    videoBlobUrl && !isVideoLoading ? 'opacity-0 pointer-events-none' : 'opacity-100'
                  }`}
                />
              )}

              {/* Native Video Stream */}
              {videoBlobUrl && (
                <video
                  ref={videoRef}
                  src={videoBlobUrl}
                  autoPlay
                  loop
                  muted={isMuted}
                  playsInline
                  className="w-full h-full object-cover"
                />
              )}

              {/* Elegant Loading Spinner & Progress Ring when downloading chunks */}
              {isVideoLoading && (
                <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/70 backdrop-blur-sm p-4 text-center">
                  <div className="relative w-16 h-16 mb-3 flex items-center justify-center">
                    <div className="absolute inset-0 rounded-full border-4 border-white/20" />
                    <div
                      className="absolute inset-0 rounded-full border-4 border-rose-500 border-t-transparent animate-spin"
                    />
                    <Film className="w-6 h-6 text-white animate-pulse" />
                  </div>
                  <span className="text-white font-extrabold text-sm tracking-wide drop-shadow">
                    Loading Short Video...
                  </span>
                  <div className="w-44 h-1.5 bg-white/20 rounded-full mt-2.5 overflow-hidden border border-white/10">
                    <div
                      className="h-full bg-gradient-to-r from-amber-400 via-rose-500 to-purple-500 rounded-full transition-all duration-200"
                      style={{ width: `${Math.max(videoLoadProgress, 12)}%` }}
                    />
                  </div>
                  <span className="text-white/70 text-[11px] font-mono mt-1.5 font-semibold">
                    {videoLoadProgress}% • HD Short Video
                  </span>
                </div>
              )}
            </div>
          )}

          {currentStory.mediaType === 'text' && (
            <div
              className="w-full h-full flex flex-col items-center justify-center p-8 text-center"
              style={{ background: currentStory.textBackground || 'linear-gradient(135deg, #f97316, #ec4899)' }}
            >
              <div className="text-xl sm:text-2xl font-black text-white drop-shadow-lg leading-relaxed whitespace-pre-wrap max-w-xs break-words">
                {currentStory.textContent}
              </div>
            </div>
          )}
        </div>

        {/* Tap navigation hot-spots (disabled when drawer open) */}
        {!isViewerDrawerOpen && !isCommentsDrawerOpen && (
          <>
            <div
              className="absolute inset-y-16 left-0 w-1/3 z-20 cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                handlePrev();
              }}
              title="Previous story"
            />
            <div
              className="absolute inset-y-16 right-0 w-1/3 z-20 cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                handleNext();
              }}
              title="Next story"
            />
          </>
        )}

        {/* Bottom Overlay: Caption, Seen By Drawer Pill, Comments Drawer Pill & Reaction Bar */}
        <div className="relative z-30 p-3.5 pt-5 space-y-2.5 bg-gradient-to-t from-black/95 via-black/70 to-transparent">
          {/* Caption */}
          {currentStory.caption && (
            <div className="p-2 rounded-2xl bg-black/55 backdrop-blur-md border border-white/10 text-xs sm:text-sm text-white font-medium drop-shadow max-w-full break-words">
              {currentStory.caption}
            </div>
          )}

          {/* Engagement Strip: Seen by, Comments count & Like Button */}
          <div className="flex items-center justify-between gap-2">
            {/* Left buttons: Seen By Pill & Comments Pill */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {/* Seen By Count & Drawer Trigger */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  triggerHaptic('medium');
                  setIsCommentsDrawerOpen(false);
                  setIsViewerDrawerOpen(true);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/20 text-xs font-semibold text-white transition-all cursor-pointer active:scale-95 shadow-sm"
                title="View seen list"
              >
                <Eye className="w-3.5 h-3.5 text-cyan-300" />
                <span>Seen by {seenCount}</span>
              </button>

              {/* Comments Section Trigger */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  triggerHaptic('medium');
                  setIsViewerDrawerOpen(false);
                  setIsCommentsDrawerOpen(true);
                  setTimeout(() => commentInputRef.current?.focus(), 150);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/20 text-xs font-semibold text-white transition-all cursor-pointer active:scale-95 shadow-sm"
                title="View and post comments"
              >
                <MessageCircle className="w-3.5 h-3.5 text-amber-300" />
                <span>Comments ({commentsList.length})</span>
              </button>
            </div>

            {/* Like Button */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleToggleLike();
              }}
              className={`px-3 py-1.5 rounded-full backdrop-blur-md border transition-all cursor-pointer active:scale-125 flex items-center gap-1.5 ${
                isLikedByMe
                  ? 'bg-rose-600/90 border-rose-500 text-white shadow-lg shadow-rose-500/40'
                  : 'bg-white/15 hover:bg-white/25 border-white/20 text-white'
              }`}
              title="Like this story"
            >
              <Heart
                className={`w-4 h-4 ${isLikedByMe ? 'fill-white stroke-white' : 'stroke-white'}`}
              />
              <span className="text-xs font-black font-mono">
                {currentStory.likes?.length || 0}
              </span>
            </button>
          </div>

          {/* Quick Reaction Bar */}
          <div className="flex items-center justify-between gap-1 pt-1 border-t border-white/10">
            {QUICK_REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleSendReaction(emoji);
                }}
                className="text-xl p-1 rounded-xl hover:bg-white/20 active:scale-125 transition-all cursor-pointer"
                title={`React with ${emoji}`}
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>

        {/* -------------------- 1. SEEN BY VIEWER LIST DRAWER -------------------- */}
        {isViewerDrawerOpen && (
          <div
            className="absolute inset-0 z-40 bg-black/60 backdrop-blur-xs flex flex-col justify-end animate-fade-in"
            onClick={(e) => {
              e.stopPropagation();
              setIsViewerDrawerOpen(false);
            }}
          >
            <div
              className="bg-slate-900 border-t border-white/15 rounded-t-[32px] p-4 max-h-[75%] flex flex-col shadow-2xl text-white animate-slide-up"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Drawer Drag handle */}
              <div className="w-10 h-1 bg-white/30 rounded-full mx-auto mb-3" />

              {/* Drawer Header */}
              <div className="flex items-center justify-between mb-3 pb-2 border-b border-white/10">
                <div>
                  <div className="flex items-center gap-2">
                    <Eye className="w-4 h-4 text-cyan-400" />
                    <h3 className="font-extrabold text-sm sm:text-base text-white">
                      Story Viewers
                    </h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/20 text-cyan-300">
                      {seenCount} Seen
                    </span>
                  </div>
                  <p className="text-[11px] text-white/60 mt-0.5">
                    Watched by {seenCount} of {members.length} roommates • Expires in {getTimeLeftString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsViewerDrawerOpen(false)}
                  className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-all cursor-pointer"
                >
                  <X className="w-4 h-4 text-white" />
                </button>
              </div>

              {/* Viewer Tabs: Seen ({seenCount}) vs Not Seen ({unseenMembers.length}) */}
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-white/5 rounded-2xl mb-3">
                <button
                  type="button"
                  onClick={() => setViewerTab('viewed')}
                  className={`py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    viewerTab === 'viewed'
                      ? 'bg-cyan-600 text-white shadow-sm'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  Viewed ({seenCount})
                </button>
                <button
                  type="button"
                  onClick={() => setViewerTab('unviewed')}
                  className={`py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    viewerTab === 'unviewed'
                      ? 'bg-cyan-600 text-white shadow-sm'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  Not Viewed ({unseenMembers.length})
                </button>
              </div>

              {/* Viewers List Content */}
              <div className="overflow-y-auto space-y-2 pr-1 max-h-64 divide-y divide-white/5">
                {viewerTab === 'viewed' && (
                  <>
                    {viewedMembers.length === 0 ? (
                      <div className="py-8 text-center text-white/50 text-xs">
                        No roommates have viewed this story yet.
                      </div>
                    ) : (
                      viewedMembers.map((m) => {
                        const hasLiked = currentStory.likes?.includes(m.uid);
                        const isSelf = m.uid === currentUser?.uid;
                        const viewerDetail = currentStory.viewerDetails?.find((v) => v.uid === m.uid);

                        return (
                          <div
                            key={m.uid}
                            className="flex items-center justify-between py-2 pt-2.5 first:pt-1"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <MemberAvatar
                                name={m.name}
                                photoURL={m.photoURL}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-xs text-white truncate">
                                    {m.name}
                                  </span>
                                  {isSelf && (
                                    <span className="text-[9px] px-1.5 py-0.2 rounded-full font-bold bg-white/20 text-white">
                                      You
                                    </span>
                                  )}
                                  {m.uid === currentStory.authorUid && (
                                    <span className="text-[9px] px-1.5 py-0.2 rounded-full font-bold bg-purple-500/30 text-purple-300">
                                      Author
                                    </span>
                                  )}
                                </div>
                                <span className="text-[10px] text-white/50 block">
                                  {viewerDetail?.viewedAt
                                    ? `Viewed ${formatTimeAgo(viewerDetail.viewedAt)}`
                                    : 'Viewed'}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              {hasLiked && (
                                <span
                                  className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-[10px] font-bold border border-rose-500/30"
                                  title="Liked this story"
                                >
                                  <Heart className="w-3 h-3 fill-rose-400 stroke-rose-400" />
                                  <span>Liked</span>
                                </span>
                              )}
                              <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400" />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </>
                )}

                {viewerTab === 'unviewed' && (
                  <>
                    {unseenMembers.length === 0 ? (
                      <div className="py-8 text-center text-white/50 text-xs">
                        🎉 Sabhi roommates ne ye story dekh li hai! (100% viewed)
                      </div>
                    ) : (
                      unseenMembers.map((m) => (
                        <div
                          key={m.uid}
                          className="flex items-center justify-between py-2 pt-2.5 first:pt-1"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="opacity-60">
                              <MemberAvatar
                                name={m.name}
                                photoURL={m.photoURL}
                                size="sm"
                              />
                            </div>
                            <div className="min-w-0">
                              <span className="font-bold text-xs text-white/80 truncate block">
                                {m.name}
                              </span>
                              <span className="text-[10px] text-white/40 block">
                                Has not seen yet
                              </span>
                            </div>
                          </div>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-white/60 font-semibold">
                            Pending
                          </span>
                        </div>
                      ))
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* -------------------- 2. COMMENTS SECTION DRAWER -------------------- */}
        {isCommentsDrawerOpen && (
          <div
            className="absolute inset-0 z-40 bg-black/60 backdrop-blur-xs flex flex-col justify-end animate-fade-in"
            onClick={(e) => {
              e.stopPropagation();
              setIsCommentsDrawerOpen(false);
            }}
          >
            <div
              className="bg-slate-900 border-t border-white/15 rounded-t-[32px] p-4 max-h-[80%] flex flex-col shadow-2xl text-white animate-slide-up"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Drawer Drag handle */}
              <div className="w-10 h-1 bg-white/30 rounded-full mx-auto mb-3" />

              {/* Drawer Header */}
              <div className="flex items-center justify-between mb-3 pb-2 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <MessageCircle className="w-4 h-4 text-amber-400" />
                  <h3 className="font-extrabold text-sm sm:text-base text-white">
                    Comments
                  </h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300">
                    {commentsList.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCommentsDrawerOpen(false)}
                  className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-all cursor-pointer"
                >
                  <X className="w-4 h-4 text-white" />
                </button>
              </div>

              {/* Comments Scrollable List */}
              <div className="overflow-y-auto space-y-3 pr-1 max-h-60 mb-3 divide-y divide-white/5">
                {commentsList.length === 0 ? (
                  <div className="py-10 text-center space-y-1">
                    <p className="text-sm font-bold text-white/80">No comments yet</p>
                    <p className="text-xs text-white/50">
                      Start the conversation with your roommates! 💬
                    </p>
                  </div>
                ) : (
                  commentsList.map((comm) => {
                    const isMyComment = comm.authorUid === currentUser?.uid;
                    const canDeleteComment = isMyComment || isAdmin || isAuthor;

                    return (
                      <div
                        key={comm.id}
                        className="flex items-start justify-between gap-2.5 py-2 first:pt-0"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <MemberAvatar
                            name={comm.authorName}
                            photoURL={comm.authorPhotoURL}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-xs text-white truncate">
                                {comm.authorName}
                              </span>
                              {comm.authorUid === currentStory.authorUid && (
                                <span className="text-[9px] px-1.5 py-0.2 rounded-full font-bold bg-purple-500/30 text-purple-300">
                                  Author
                                </span>
                              )}
                              <span className="text-[10px] text-white/40">
                                {formatTimeAgo(comm.createdAt)}
                              </span>
                            </div>
                            <p className="text-xs text-white/90 font-normal leading-relaxed mt-0.5 break-words">
                              {comm.text}
                            </p>
                          </div>
                        </div>

                        {canDeleteComment && (
                          <button
                            type="button"
                            onClick={() => handleDeleteComment(comm.id)}
                            className="p-1 rounded-md text-white/40 hover:text-rose-400 hover:bg-white/10 transition-all shrink-0 cursor-pointer"
                            title="Delete comment"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Quick Emojis Row for commenting */}
              <div className="flex items-center gap-1 pb-2 overflow-x-auto no-scrollbar">
                {COMMENT_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      setCommentInput((prev) => prev + emoji);
                    }}
                    className="p-1.5 text-base rounded-lg hover:bg-white/10 transition-all cursor-pointer shrink-0"
                  >
                    {emoji}
                  </button>
                ))}
              </div>

              {/* Post Comment Input Bar */}
              <form onSubmit={handlePostComment} className="flex items-center gap-2 pt-1">
                <input
                  ref={commentInputRef}
                  type="text"
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  placeholder={`Reply to ${currentStory.authorName}...`}
                  className="flex-1 bg-white/10 hover:bg-white/15 focus:bg-white/20 border border-white/20 focus:border-amber-400 rounded-2xl px-3.5 py-2 text-xs text-white placeholder-white/50 outline-none transition-all"
                  maxLength={300}
                />
                <button
                  type="submit"
                  disabled={!commentInput.trim() || isSubmittingComment}
                  className="p-2 rounded-2xl bg-gradient-to-r from-amber-500 to-rose-500 hover:from-amber-400 hover:to-rose-400 disabled:opacity-40 disabled:cursor-not-allowed text-white shadow-md transition-all cursor-pointer active:scale-95 shrink-0"
                  title="Send comment"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalMarkup, document.body) : modalMarkup;
};
