import React, { useState, useEffect, useMemo } from 'react';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { triggerHaptic } from '../../lib/haptics';
import { storyService, filterActiveStories } from '../../services/storyService';
import { RoomStory } from '../../types';
import { MemberAvatar } from '../common/MemberAvatar';
import { StoryViewerModal } from './StoryViewerModal';
import { Camera, MessageCircle, Eye } from 'lucide-react';

interface Props {
  onOpenMessenger?: () => void;
  onNotifySuccess?: (msg: string) => void;
  onNotifyError?: (msg: string) => void;
}

export const StoriesTray: React.FC<Props> = ({
  onOpenMessenger,
  onNotifySuccess,
  onNotifyError,
}) => {
  const { roomId, members } = useRoom();
  const { currentUser } = useAuth();
  const { isDark } = useTheme();

  const [stories, setStories] = useState<RoomStory[]>([]);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [isViewerOpen, setIsViewerOpen] = useState(false);
  const [selectedStoryId, setSelectedStoryId] = useState<string | undefined>(undefined);

  // Subscribe to real-time room stories
  useEffect(() => {
    if (!currentUser?.uid || !roomId) {
      setStories([]);
      return;
    }
    const unsub = storyService.subscribeStories(
      roomId,
      (list) => setStories(list),
      (err) => console.warn('Stories listener notice:', err)
    );
    return () => unsub();
  }, [currentUser?.uid, roomId]);

  // Periodically re-check 24h expiry while Dashboard stays open
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const myUid = currentUser?.uid || '';

  // Strictly active (< 24h) stories
  const activeStories = useMemo(
    () => filterActiveStories(stories, nowTick),
    [stories, nowTick]
  );

  // Group all active stories by author; Unseen first (vivid color), Seen later (Black & White)
  const groupedAuthors = useMemo(() => {
    const authorMap = new Map<string, RoomStory[]>();
    activeStories.forEach((s) => {
      if (!authorMap.has(s.authorUid)) {
        authorMap.set(s.authorUid, []);
      }
      authorMap.get(s.authorUid)!.push(s);
    });

    const list = Array.from(authorMap.entries()).map(([authorUid, authorStories]) => {
      const member = members.find((m) => m.uid === authorUid);
      const authorName =
        authorUid === myUid
          ? 'Your Status'
          : member?.name || authorStories[0]?.authorName || 'Roommate';
      const authorPhotoURL = member?.photoURL || authorStories[0]?.authorPhotoURL;
      const allViewed = authorStories.every((s) => s.viewedBy?.includes(myUid));
      const unseenCount = authorStories.filter(
        (s) => !s.viewedBy?.includes(myUid)
      ).length;

      return {
        authorUid,
        authorName,
        authorPhotoURL,
        stories: authorStories,
        allViewed,
        unseenCount,
      };
    });

    // Unseen stories always appear first
    list.sort((a, b) => Number(a.allViewed) - Number(b.allViewed));
    return list;
  }, [activeStories, members, myUid]);

  const totalUnseenStories = useMemo(
    () => groupedAuthors.reduce((acc, item) => acc + item.unseenCount, 0),
    [groupedAuthors]
  );

  const handleOpenMemberStory = (memberStories: RoomStory[]) => {
    triggerHaptic('light');
    const firstUnseen = memberStories.find((s) => !s.viewedBy?.includes(myUid));
    setSelectedStoryId((firstUnseen || memberStories[0]).id);
    setIsViewerOpen(true);
  };

  // If no stories exist at all in last 24h, render compact link directing to Messenger Status
  if (groupedAuthors.length === 0) {
    return (
      <div
        id="room-stories-tray"
        className="ios-glass-card px-4 py-3 flex items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#34C782]/15 text-[#143D2E] dark:text-[#3CD088] flex items-center justify-center shrink-0">
            <Camera className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#143D2E] dark:text-[#F0FAF5] truncate">
              Room Stories
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Post a 24h photo, video, or text status inside Messenger
            </p>
          </div>
        </div>

        {onOpenMessenger && (
          <button
            type="button"
            onClick={() => {
              triggerHaptic('selection');
              onOpenMessenger();
            }}
            className="px-3 py-1.5 rounded-xl bg-[#143D2E] dark:bg-[#3CD088] text-white dark:text-[#08130F] text-[11px] font-bold flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-95 whitespace-nowrap"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>Open Messenger</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      id="room-stories-tray"
      className="ios-glass-card p-3.5 sm:p-4 transition-all relative"
    >
      {/* Tray Header */}
      <div
        className={`flex items-center justify-between pb-2.5 mb-2.5 border-b ${
          isDark ? 'border-[#3CD088]/12' : 'border-[#143D2E]/10'
        }`}
      >
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[#143D2E] dark:text-[#3CD088] flex items-center gap-1.5">
            <Camera className="w-3.5 h-3.5" />
            <span>Room Stories</span>
          </span>
          {totalUnseenStories > 0 ? (
            <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-[#34C782]/20 text-[#143D2E] dark:text-[#4EE29A] border border-[#34C782]/30">
              {totalUnseenStories} Unseen
            </span>
          ) : (
            <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-slate-200/80 dark:bg-white/10 text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Eye className="w-3 h-3" />
              <span>All Seen</span>
            </span>
          )}
        </div>

        {onOpenMessenger && (
          <button
            type="button"
            onClick={() => {
              triggerHaptic('selection');
              onOpenMessenger();
            }}
            className="text-[11px] font-bold text-[#007AFF] dark:text-sky-400 hover:underline flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>Post in Messenger</span>
          </button>
        )}
      </div>

      {/* Horizontal Stories Row: Unseen in Full Color, Seen turned Black & White */}
      <div className="flex items-center gap-3.5 sm:gap-4 overflow-x-auto pb-1 pt-0.5 no-scrollbar">
        {groupedAuthors.map((item) => (
          <button
            key={item.authorUid}
            type="button"
            onClick={() => handleOpenMemberStory(item.stories)}
            className="flex flex-col items-center gap-1.5 shrink-0 cursor-pointer group focus:outline-none"
          >
            <div className="relative">
              <div
                className={`p-[2.5px] rounded-full transition-all duration-300 group-hover:scale-105 ${
                  item.allViewed
                    ? 'bg-slate-300 dark:bg-slate-700'
                    : 'bg-gradient-to-tr from-[#34C782] via-[#007AFF] to-emerald-400 shadow-[0_4px_14px_-2px_rgba(52,199,130,0.45)]'
                }`}
              >
                <div
                  className={`p-0.5 rounded-full transition-all duration-300 ${
                    isDark ? 'bg-[#0C1D16]' : 'bg-white'
                  } ${item.allViewed ? 'grayscale contrast-110 opacity-75' : ''}`}
                >
                  <MemberAvatar
                    name={item.authorName}
                    photoURL={item.authorPhotoURL}
                    size="md"
                  />
                </div>
              </div>

              {!item.allViewed && (
                <span
                  className={`absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#007AFF] text-white text-[9.5px] font-extrabold flex items-center justify-center ring-2 shadow-sm ${
                    isDark ? 'ring-[#0C1D16]' : 'ring-white'
                  }`}
                >
                  {item.unseenCount}
                </span>
              )}
            </div>

            <span
              className={`text-[11px] truncate max-w-[70px] transition-colors ${
                item.allViewed
                  ? 'font-medium text-slate-400 dark:text-slate-500'
                  : isDark
                  ? 'font-extrabold text-white'
                  : 'font-extrabold text-[#143D2E]'
              }`}
            >
              {item.authorName}
            </span>
          </button>
        ))}
      </div>

      {/* Story Viewer Modal */}
      <StoryViewerModal
        isOpen={isViewerOpen}
        onClose={() => setIsViewerOpen(false)}
        stories={activeStories}
        initialStoryId={selectedStoryId}
        onNotifySuccess={onNotifySuccess}
        onNotifyError={onNotifyError}
      />
    </div>
  );
};
