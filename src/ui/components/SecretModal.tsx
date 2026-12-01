import { useEffect, useState } from 'react';
import { Eye, Sparkles, X } from 'lucide-react';
import { bossAsciiArt, bossPhotoUrl } from '../assets/bossAssets';

interface SecretModalProps {
  onClose: () => void;
}

export function SecretModal({ onClose }: SecretModalProps) {
  const [showOriginal, setShowOriginal] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="secret-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Секретная страница"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="secret-card anim-enter">
        <div className="secret-header">
          <span className="secret-badge">
            <Sparkles size={13} />
            БОСС 42
          </span>
          <div className="row-actions secret-actions">
            <button
              type="button"
              className="btn btn--secondary secret-toggle-btn"
              onClick={() => setShowOriginal((prev) => !prev)}
            >
              <Eye size={13} />
              {showOriginal ? 'ASCII' : 'Оригинал'}
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label="Закрыть"
              onClick={onClose}
            >
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="secret-stage">
          {showOriginal ? (
            <div className="secret-photo-wrap">
              <img
                src={bossPhotoUrl}
                alt="Оригинал"
                className="secret-photo"
                draggable={false}
              />
            </div>
          ) : (
            <div className="secret-ascii-wrap" aria-label="ASCII-портрет с глитч-эффектом">
              <pre className="secret-ascii secret-ascii--base">{bossAsciiArt}</pre>
              <pre className="secret-ascii secret-ascii--glitch-r" aria-hidden="true">
                {bossAsciiArt}
              </pre>
              <pre className="secret-ascii secret-ascii--glitch-c" aria-hidden="true">
                {bossAsciiArt}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
