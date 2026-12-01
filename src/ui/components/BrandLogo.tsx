import { useEffect, useRef, useState } from 'react';
import { bossPhotoUrl } from '../assets/bossAssets';

interface BrandLogoProps {
  size?: number;
  onLongPress?: () => void;
}

const HOLD_DURATION_MS = 550;

export function BrandLogo({ size = 28, onLongPress }: BrandLogoProps) {
  const [holding, setHolding] = useState(false);
  const timerRef = useRef<number | null>(null);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setHolding(false);
  };

  useEffect(() => clearTimer, []);

  const handlePointerDown = () => {
    if (!onLongPress) return;
    clearTimer();
    setHolding(true);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setHolding(false);
      onLongPress();
    }, HOLD_DURATION_MS);
  };

  return (
    <button
      type="button"
      className={`brand-logo ${holding ? 'brand-logo--holding' : ''}`}
      style={{ width: size, height: size }}
      aria-label="Логотип AutoRep (зажмите для секрета)"
      title="Зажмите логотип..."
      onPointerDown={handlePointerDown}
      onPointerUp={clearTimer}
      onPointerLeave={clearTimer}
      onPointerCancel={clearTimer}
      onContextMenu={(e) => e.preventDefault()}
    >
      <img src={bossPhotoUrl} alt="AutoRep" draggable={false} />
    </button>
  );
}
