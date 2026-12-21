import React, { useState } from 'react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { PWAInstallModal } from './PWAInstallModal';
import { triggerHaptic } from '../../lib/haptics';
import { Download, Smartphone } from 'lucide-react';

interface Props {
  className?: string;
  onNotifySuccess?: (msg: string) => void;
}

export const PWAInstallButton: React.FC<Props> = ({ className, onNotifySuccess }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showModal, setShowModal] = useState(false);

  // If already running as an installed PWA, hide the button
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    triggerHaptic('medium');
    if (isInstallable) {
      const success = await install();
      if (success && onNotifySuccess) {
        onNotifySuccess('App installed successfully! 🎉');
      }
    } else {
      setShowModal(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          className ||
          'flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-md shadow-indigo-600/25 active:scale-95'
        }
        title="Install Room Khata App on device"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Install App</span>
        <span className="sm:hidden">Install</span>
      </button>

      <PWAInstallModal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        onInstall={install}
        isInstallable={isInstallable}
        isIOS={isIOS}
      />
    </>
  );
};
