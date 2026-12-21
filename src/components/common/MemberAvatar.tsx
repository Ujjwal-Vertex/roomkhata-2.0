import React, { useState } from 'react';
import { Camera, ShieldCheck } from 'lucide-react';

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';

interface Props {
  name: string;
  photoURL?: string | null;
  size?: AvatarSize;
  className?: string;
  isEditable?: boolean;
  onEdit?: () => void;
  isAdmin?: boolean;
  showRoleBadge?: boolean;
}

const SIZE_MAP: Record<
  AvatarSize,
  { container: string; text: string; cameraBtn: string; cameraIcon: string; badge: string; badgeIcon: string }
> = {
  xs: {
    container: 'w-6 h-6 rounded-lg text-[10px]',
    text: 'text-[10px] font-bold',
    cameraBtn: 'w-3.5 h-3.5 -bottom-0.5 -right-0.5',
    cameraIcon: 'w-2 h-2',
    badge: 'w-3 h-3 -top-1 -right-1',
    badgeIcon: 'w-2 h-2',
  },
  sm: {
    container: 'w-8 h-8 rounded-xl text-xs',
    text: 'text-xs font-bold',
    cameraBtn: 'w-4 h-4 -bottom-1 -right-1',
    cameraIcon: 'w-2.5 h-2.5',
    badge: 'w-3.5 h-3.5 -top-1 -right-1',
    badgeIcon: 'w-2 h-2',
  },
  md: {
    container: 'w-10 h-10 rounded-xl text-sm',
    text: 'text-sm font-bold',
    cameraBtn: 'w-5 h-5 -bottom-1 -right-1',
    cameraIcon: 'w-3 h-3',
    badge: 'w-4 h-4 -top-1 -right-1',
    badgeIcon: 'w-2.5 h-2.5',
  },
  lg: {
    container: 'w-12 h-12 rounded-2xl text-base',
    text: 'text-base font-bold',
    cameraBtn: 'w-5.5 h-5.5 -bottom-1 -right-1',
    cameraIcon: 'w-3.5 h-3.5',
    badge: 'w-4.5 h-4.5 -top-1 -right-1',
    badgeIcon: 'w-3 h-3',
  },
  xl: {
    container: 'w-16 h-16 rounded-2xl text-xl',
    text: 'text-xl font-extrabold',
    cameraBtn: 'w-6 h-6 -bottom-1 -right-1',
    cameraIcon: 'w-3.5 h-3.5',
    badge: 'w-5 h-5 -top-1 -right-1',
    badgeIcon: 'w-3 h-3',
  },
  '2xl': {
    container: 'w-20 h-20 rounded-3xl text-2xl',
    text: 'text-2xl font-extrabold',
    cameraBtn: 'w-7 h-7 -bottom-1.5 -right-1.5',
    cameraIcon: 'w-4 h-4',
    badge: 'w-6 h-6 -top-1 -right-1',
    badgeIcon: 'w-3.5 h-3.5',
  },
};

const GRADIENTS = [
  'from-indigo-600 to-violet-600',
  'from-blue-600 to-cyan-600',
  'from-emerald-600 to-teal-600',
  'from-rose-600 to-pink-600',
  'from-amber-600 to-orange-600',
  'from-purple-600 to-fuchsia-600',
];

export const MemberAvatar: React.FC<Props> = ({
  name,
  photoURL,
  size = 'md',
  className = '',
  isEditable = false,
  onEdit,
  isAdmin = false,
  showRoleBadge = false,
}) => {
  const [imageError, setImageError] = useState(false);

  // Deterministic gradient selection
  const charCode = (name || 'M').charCodeAt(0);
  const gradient = GRADIENTS[charCode % GRADIENTS.length];
  const initial = (name || 'M').trim().charAt(0).toUpperCase();

  const cfg = SIZE_MAP[size];

  const hasValidPhoto = Boolean(photoURL && photoURL.trim() && !imageError);

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      {/* Avatar Container */}
      <div
        className={`${cfg.container} overflow-hidden flex items-center justify-center select-none shadow-xs border border-white/10 ${
          hasValidPhoto ? 'bg-slate-800' : `bg-gradient-to-tr ${gradient} text-white`
        }`}
      >
        {hasValidPhoto ? (
          <img
            src={photoURL!}
            alt={name}
            className="w-full h-full object-cover rounded-[inherit]"
            onError={() => setImageError(true)}
            loading="lazy"
          />
        ) : (
          <span className={cfg.text}>{initial}</span>
        )}
      </div>

      {/* Admin Crown / Shield Badge */}
      {showRoleBadge && isAdmin && (
        <span
          className={`absolute ${cfg.badge} rounded-full bg-amber-500 text-slate-950 flex items-center justify-center shadow-xs border border-white dark:border-slate-900`}
          title="Admin"
        >
          <ShieldCheck className={cfg.badgeIcon} />
        </span>
      )}

      {/* Edit DP Button */}
      {isEditable && onEdit && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onEdit();
          }}
          className={`absolute ${cfg.cameraBtn} rounded-full bg-indigo-600 hover:bg-indigo-500 text-white flex items-center justify-center shadow-md border-2 border-white dark:border-slate-900 cursor-pointer transition-transform active:scale-90`}
          title="Change Display Picture"
          aria-label="Change Display Picture"
        >
          <Camera className={cfg.cameraIcon} />
        </button>
      )}
    </div>
  );
};
