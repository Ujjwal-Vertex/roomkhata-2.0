import React, { useEffect, useState } from 'react';
import { useAdmin } from '../../context/AdminContext';
import { useTheme } from '../../context/ThemeContext';
import { RoomKhataEmblemSvg } from './RoomKhataLogo';

interface BrandLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP = {
  xs: 'w-7 h-7 rounded-[8px]',
  sm: 'w-8 h-8 rounded-[9px]',
  md: 'w-10 h-10 rounded-[11px]',
  lg: 'w-14 h-14 rounded-[15px]',
  xl: 'w-20 h-20 rounded-[22px]',
};

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 'sm', className = '' }) => {
  const { resolvedLogoUrl, appConfig } = useAdmin();
  const { paletteTheme } = useTheme();
  const [customSrc, setCustomSrc] = useState<string | null>(null);

  const isCustomLogo = appConfig.logoPreset === 'custom' || (appConfig.logoPreset && appConfig.logoPreset !== 'forest-ledger');

  useEffect(() => {
    if (isCustomLogo && resolvedLogoUrl) {
      setCustomSrc(resolvedLogoUrl);
    } else {
      setCustomSrc(null);
    }
  }, [isCustomLogo, resolvedLogoUrl]);

  return (
    <div
      className={`${SIZE_MAP[size]} shrink-0 select-none overflow-hidden ring-1 ring-white/25 shadow-[0_6px_18px_-4px_rgba(9,36,27,0.45)] ${className}`}
    >
      {customSrc ? (
        <img
          src={customSrc}
          alt={`${appConfig.appName || 'ROOMKHATA 2.0'} Logo`}
          onError={() => setCustomSrc(null)}
          className="w-full h-full object-cover"
          draggable={false}
        />
      ) : (
        <RoomKhataEmblemSvg paletteId={paletteTheme} />
      )}
    </div>
  );
};
