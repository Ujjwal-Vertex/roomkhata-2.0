import React, { useEffect, useState } from 'react';
import { animate, useMotionValue } from 'motion/react';
import { formatINR } from '../../lib/currency';

interface AnimatedRupeeProps {
  paise: number;
  showSign?: boolean;
  className?: string;
}

/**
 * Smoothly rolls INR values using GPU-friendly motion animation on mount & value updates.
 * Honors reduced-motion automatically via MotionConfig.
 */
export const AnimatedRupee: React.FC<AnimatedRupeeProps> = ({
  paise,
  showSign = false,
  className = '',
}) => {
  const motionVal = useMotionValue(paise);
  const [displayPaise, setDisplayPaise] = useState(paise);

  useEffect(() => {
    const controls = animate(motionVal, paise, {
      duration: 0.45,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => {
        setDisplayPaise(Math.round(latest));
      },
    });
    return () => controls.stop();
  }, [paise, motionVal]);

  return <span className={className}>{formatINR(displayPaise, showSign)}</span>;
};
