import { useState } from 'react';
import { Send } from 'lucide-react';
import type { ExtensionSettings, PlatformId, VkPostMode } from '../../core/types';

interface PlatformsTabProps {
  settings: ExtensionSettings;
  onChange: (next: ExtensionSettings) => void;
}

const PLATFORM_LABELS: Record<string, string> = {
  steam: 'Steam',
  vk: 'ВКонтакте',
};

export function PlatformsTab({ settings, onChange }: PlatformsTabProps) {
  const platformKeys = Object.keys(settings.platforms);
  const [selected, setSelected] = useState<PlatformId>(platformKeys[0] ?? 'steam');
  const cfg = settings.platforms[selected] ?? settings.platforms[platformKeys[0]];

  const updatePlatform = (
    platform: PlatformId,
    patch: Partial<ExtensionSettings['platforms'][string]>,
  ) => {
    onChange({
      ...settings,
      platforms: {
        ...settings.platforms,
        [platform]: {
          ...settings.platforms[platform],
          ...patch,
        },
      },
    });
  };

  if (!cfg) return null;

  return (
    <div className="card anim-enter">
      <div className="card-header">
        <span className="card-title">
          <Send size={15} color="#1db954" />
          Платформа
        </span>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={cfg.enabled}
            onChange={(e) => updatePlatform(selected, { enabled: e.target.checked })}
          />
          Включена
        </label>
      </div>

      <div className="field">
        <label className="label">Выбор платформы</label>
        <select
          className="select"
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
        >
          {platformKeys.map((key) => (
            <option key={key} value={key}>
              {PLATFORM_LABELS[key] ?? key.toUpperCase()}
            </option>
          ))}
        </select>
      </div>

      <div className="field-row-3">
        <div className="field">
          <label className="label">От (сек)</label>
          <input
            className="input"
            type="number"
            min={5}
            value={cfg.minDelaySec}
            onChange={(e) =>
              updatePlatform(selected, { minDelaySec: Math.max(5, Number(e.target.value)) })
            }
          />
        </div>
        <div className="field">
          <label className="label">До (сек)</label>
          <input
            className="input"
            type="number"
            min={10}
            value={cfg.maxDelaySec}
            onChange={(e) =>
              updatePlatform(selected, { maxDelaySec: Math.max(10, Number(e.target.value)) })
            }
          />
        </div>
        <div className="field">
          <label className="label">Лимит (ч)</label>
          <input
            className="input"
            type="number"
            min={1}
            max={72}
            value={cfg.cooldownHours}
            onChange={(e) =>
              updatePlatform(selected, { cooldownHours: Math.max(1, Number(e.target.value)) })
            }
          />
        </div>
      </div>

      {selected === 'vk' && (
        <div className="field">
          <label className="label">Куда оставлять роспись</label>
          <select
            className="select"
            value={cfg.vkPostMode ?? 'wall'}
            onChange={(e) =>
              updatePlatform('vk', { vkPostMode: e.target.value as VkPostMode })
            }
          >
            <option value="wall">На стене пользователя</option>
            <option value="pinned_or_latest_comment">В комментариях под постом</option>
          </select>
        </div>
      )}
    </div>
  );
}
