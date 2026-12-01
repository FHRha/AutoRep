import { ExternalLink, Filter, HelpCircle, Settings, Trash2 } from 'lucide-react';
import type { ExtensionSettings } from '../../core/types';
import { STANDARD_STOP_WORDS } from '../../utils/stopwords';
import { SecretInput } from './SecretInput';

interface SettingsTabProps {
  settings: ExtensionSettings;
  onChange: (next: ExtensionSettings) => void;
  onOpenGuide: () => void;
  onClearAllQueue: () => void;
  showOptionsLink: boolean;
}

export function SettingsTab({
  settings,
  onChange,
  onOpenGuide,
  onClearAllQueue,
  showOptionsLink,
}: SettingsTabProps) {
  return (
    <>
      <div className="card anim-enter">
        <div className="card-header">
          <span className="card-title">
            <Filter size={15} color="#1db954" />
            Фильтры донатов
          </span>
        </div>

        <div className="field-row">
          <div className="field">
            <label className="label">Мин. сумма (RUB)</label>
            <input
              className="input"
              type="number"
              min={0}
              value={settings.filters.minAmount}
              onChange={(e) =>
                onChange({
                  ...settings,
                  filters: { ...settings.filters, minAmount: Math.max(0, Number(e.target.value)) },
                })
              }
            />
          </div>
          <div className="field">
            <label className="label">Триггеры (через запятую)</label>
            <input
              className="input"
              placeholder="роспись, +rep"
              value={settings.filters.triggers.join(', ')}
              onChange={(e) =>
                onChange({
                  ...settings,
                  filters: {
                    ...settings.filters,
                    triggers: e.target.value
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean),
                  },
                })
              }
            />
          </div>
        </div>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={settings.filters.acceptAnyDonationWithLink}
            onChange={(e) =>
              onChange({
                ...settings,
                filters: { ...settings.filters, acceptAnyDonationWithLink: e.target.checked },
              })
            }
          />
          Любой донат со ссылкой (без триггеров)
        </label>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={settings.filters.preventDuplicateUsers}
            onChange={(e) =>
              onChange({
                ...settings,
                filters: { ...settings.filters, preventDuplicateUsers: e.target.checked },
              })
            }
          />
          Не повторять роспись одному юзеру
        </label>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={settings.filters.maskStopWords}
            onChange={(e) =>
              onChange({
                ...settings,
                filters: { ...settings.filters, maskStopWords: e.target.checked },
              })
            }
          />
          Скрывать стоп-слова (Twitch / YouTube)
        </label>

        <div className="field">
          <label className="label">Стоп-слова (через запятую)</label>
          <SecretInput
            placeholder="слово1, слово2..."
            ariaLabel="Стоп-слова"
            value={
              (settings.filters.customStopWords.length > 0
                ? settings.filters.customStopWords
                : STANDARD_STOP_WORDS
              ).join(', ')
            }
            onChange={(val) =>
              onChange({
                ...settings,
                filters: {
                  ...settings.filters,
                  customStopWords: val
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean),
                },
              })
            }
          />
        </div>
      </div>

      <div className="card anim-enter">
        <div className="card-header">
          <span className="card-title">
            <Settings size={15} color="#1db954" />
            Управление
          </span>
        </div>

        <div className="row-actions">
          <button type="button" className="btn btn--secondary" onClick={onOpenGuide}>
            <HelpCircle size={13} />
            Открыть гайд
          </button>
          <button type="button" className="btn btn--ghost" onClick={onClearAllQueue}>
            <Trash2 size={13} />
            Очистить очередь
          </button>
          {showOptionsLink && (
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => chrome.runtime.openOptionsPage()}
            >
              <ExternalLink size={13} />
              Во весь экран
            </button>
          )}
        </div>
      </div>
    </>
  );
}
