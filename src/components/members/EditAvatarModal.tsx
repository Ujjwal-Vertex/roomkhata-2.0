import React, { useState, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { roomService } from '../../services/roomService';
import { RoomMember } from '../../types';
import { MemberAvatar } from '../common/MemberAvatar';
import { triggerHaptic } from '../../lib/haptics';
import {
  Camera,
  Upload,
  Sparkles,
  Link as LinkIcon,
  Trash2,
  X,
  Check,
  User,
  Image as ImageIcon,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  roomId: string | null;
  member: RoomMember;
  onSuccess: (msg: string) => void;
  onError: (err: string) => void;
}

// 12 curated vibrant avatar presets (SVG Data URLs)
const AVATAR_PRESETS = [
  // 1. Cool Indigo Glasses
  'https://api.dicebear.com/7.x/bottts/svg?seed=Felix&backgroundColor=6366f1',
  // 2. Friendly Smile
  'https://api.dicebear.com/7.x/adventurer/svg?seed=Aiden&backgroundColor=3b82f6',
  // 3. Chill Gamer
  'https://api.dicebear.com/7.x/adventurer/svg?seed=Zoe&backgroundColor=10b981',
  // 4. Tech Wizard
  'https://api.dicebear.com/7.x/bottts/svg?seed=Cosmo&backgroundColor=8b5cf6',
  // 5. Chef / Foodie
  'https://api.dicebear.com/7.x/adventurer/svg?seed=Cookie&backgroundColor=f59e0b',
  // 6. Modern Cool
  'https://api.dicebear.com/7.x/adventurer/svg?seed=Shadow&backgroundColor=ec4899',
  // 7. Minimalist Robot
  'https://api.dicebear.com/7.x/bottts/svg?seed=Spooky&backgroundColor=06b6d4',
  // 8. Dynamic Explorer
  'https://api.dicebear.com/7.x/adventurer/svg?seed=Bandit&backgroundColor=14b8a6',
  // 9. Calm Student
  'https://api.dicebear.com/7.x/adventurer/svg?seed=Casper&backgroundColor=64748b',
  // 10. Star Performer
  'https://api.dicebear.com/7.x/adventurer/svg?seed=Max&backgroundColor=ef4444',
  // 11. Pixel Buddy
  'https://api.dicebear.com/7.x/bottts/svg?seed=Buddy&backgroundColor=84cc16',
  // 12. Gold Boss
  'https://api.dicebear.com/7.x/adventurer/svg?seed=Leo&backgroundColor=eab308',
];

export const EditAvatarModal: React.FC<Props> = ({
  isOpen,
  onClose,
  roomId,
  member,
  onSuccess,
  onError,
}) => {
  const { currentUser, updateUserProfilePhoto } = useAuth();
  const [selectedPhoto, setSelectedPhoto] = useState<string>(member.photoURL || '');
  const [customUrl, setCustomUrl] = useState('');
  const [activeTab, setActiveTab] = useState<'upload' | 'presets' | 'url'>('upload');
  const [isProcessing, setIsProcessing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const isMe = currentUser?.uid === member.uid;

  // Process uploaded image file through canvas compression to keep size < 30KB
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      onError('Please select a valid image file');
      return;
    }

    setIsProcessing(true);
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        try {
          // Render to 200x200 canvas
          const canvas = document.createElement('canvas');
          const size = 200;
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            setSelectedPhoto(event.target?.result as string);
            setIsProcessing(false);
            return;
          }

          // Center crop
          const minDim = Math.min(img.width, img.height);
          const sx = (img.width - minDim) / 2;
          const sy = (img.height - minDim) / 2;
          ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);

          // Compress as JPEG data URL with quality 0.82
          const compressed = canvas.toDataURL('image/jpeg', 0.82);
          setSelectedPhoto(compressed);
        } catch (err) {
          console.error('Image compression error:', err);
          setSelectedPhoto(event.target?.result as string);
        } finally {
          setIsProcessing(false);
        }
      };
      img.onerror = () => {
        setIsProcessing(false);
        onError('Could not load image');
      };
      img.src = event.target?.result as string;
    };
    reader.onerror = () => {
      setIsProcessing(false);
      onError('Failed to read file');
    };
    reader.readAsDataURL(file);
  };

  const handleApplyPreset = (url: string) => {
    triggerHaptic('light');
    setSelectedPhoto(url);
  };

  const handleApplyUrl = () => {
    if (!customUrl.trim()) return;
    triggerHaptic('light');
    setSelectedPhoto(customUrl.trim());
  };

  const handleRemovePhoto = () => {
    triggerHaptic('medium');
    setSelectedPhoto('');
  };

  const handleSave = async () => {
    triggerHaptic('medium');
    setIsProcessing(true);
    try {
      await roomService.updateMemberPhotoURL(roomId, member.uid, selectedPhoto);

      // If updating own profile, sync to AuthContext
      if (isMe) {
        await updateUserProfilePhoto(selectedPhoto);
      }

      onSuccess(
        selectedPhoto
          ? `Display picture updated for ${member.name}!`
          : `Profile picture removed for ${member.name}`
      );
      onClose();
    } catch (err: any) {
      console.error('Save DP error:', err);
      onError(err.message || 'Failed to save profile picture');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md p-5 sm:p-6 shadow-2xl relative animate-scale-up text-white max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-3.5 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-400 flex items-center justify-center">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-white text-base">
                {isMe ? 'Your Profile Photo (DP)' : `Edit DP: ${member.name}`}
              </h3>
              <p className="text-xs text-slate-400">
                Choose a photo to represent you in Room Khata
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="mt-4 space-y-4 overflow-y-auto pr-1">
          {/* Live Preview Box */}
          <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800/80 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <MemberAvatar
                name={member.name}
                photoURL={selectedPhoto}
                size="xl"
                className="ring-2 ring-indigo-500/40 ring-offset-2 ring-offset-slate-900"
              />
              <div className="min-w-0">
                <span className="font-bold text-sm block truncate text-white">
                  {member.name}
                </span>
                <span className="text-xs text-slate-400 block truncate">
                  {selectedPhoto ? 'Custom DP Selected' : 'Monogram (Default)'}
                </span>
              </div>
            </div>

            {selectedPhoto && (
              <button
                type="button"
                onClick={handleRemovePhoto}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-rose-400 hover:text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 transition-all cursor-pointer"
                title="Remove photo"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove</span>
              </button>
            )}
          </div>

          {/* Tab Selector */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-950/80 rounded-xl border border-slate-800 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setActiveTab('upload')}
              className={`py-2 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'upload'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('presets')}
              className={`py-2 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'presets'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Avatars</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('url')}
              className={`py-2 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'url'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <LinkIcon className="w-3.5 h-3.5" />
              <span>Image URL</span>
            </button>
          </div>

          {/* Tab 1: Upload from device / camera */}
          {activeTab === 'upload' && (
            <div className="space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-700 hover:border-indigo-500 rounded-2xl p-6 text-center cursor-pointer transition-colors bg-slate-950/30 hover:bg-slate-950/50"
              >
                <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center mx-auto mb-2.5">
                  <Camera className="w-6 h-6" />
                </div>
                <p className="font-bold text-sm text-slate-200">
                  Take a photo or choose from gallery
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Supports JPG, PNG, WebP (automatically compressed)
                </p>
              </div>
            </div>
          )}

          {/* Tab 2: 12 Presets */}
          {activeTab === 'presets' && (
            <div className="space-y-2">
              <p className="text-xs text-slate-400">
                Choose from popular styles for your roommate profile:
              </p>
              <div className="grid grid-cols-4 gap-2.5 max-h-48 overflow-y-auto p-1">
                {AVATAR_PRESETS.map((presetUrl, index) => {
                  const isSelected = selectedPhoto === presetUrl;
                  return (
                    <button
                      key={index}
                      type="button"
                      onClick={() => handleApplyPreset(presetUrl)}
                      className={`relative p-1 rounded-2xl border transition-all cursor-pointer aspect-square flex items-center justify-center ${
                        isSelected
                          ? 'border-indigo-500 ring-2 ring-indigo-500/50 bg-indigo-500/20'
                          : 'border-slate-800 hover:border-slate-700 bg-slate-950/40'
                      }`}
                    >
                      <img
                        src={presetUrl}
                        alt={`Avatar ${index + 1}`}
                        className="w-full h-full object-cover rounded-xl"
                      />
                      {isSelected && (
                        <div className="absolute top-1 right-1 w-4 h-4 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow-xs">
                          <Check className="w-2.5 h-2.5" />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Tab 3: Image URL */}
          {activeTab === 'url' && (
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  Direct Image URL (HTTPS)
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={customUrl}
                    onChange={(e) => setCustomUrl(e.target.value)}
                    placeholder="https://example.com/my-photo.jpg"
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={handleApplyUrl}
                    className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer transition-colors"
                  >
                    Apply
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="mt-5 pt-3.5 border-t border-slate-800 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isProcessing}
            className="flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 shadow-md transition-all cursor-pointer active:scale-95 disabled:opacity-50"
          >
            <Check className="w-4 h-4" />
            <span>{isProcessing ? 'Saving...' : 'Save DP'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
