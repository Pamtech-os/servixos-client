'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * Seconds left until `deadline` (epoch ms), ticking once a second; calls `onExpire` once at zero.
 * Pass null to pause.
 */
export const useCountdown = (deadline: number | null, onExpire?: () => void): number => {
  const [now, setNow] = useState(() => Date.now());
  const onExpireRef = useRef(onExpire);

  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    if (deadline === null) return;

    const tick = () => {
      const current = Date.now();
      setNow(current);
      if (current >= deadline) {
        window.clearInterval(intervalId);
        onExpireRef.current?.();
      }
    };

    const intervalId = window.setInterval(tick, 1000);
    tick();
    return () => window.clearInterval(intervalId);
  }, [deadline]);

  return deadline === null ? 0 : Math.max(0, Math.ceil((deadline - now) / 1000));
};

export const formatCountdown = (totalSeconds: number): string => {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
};
