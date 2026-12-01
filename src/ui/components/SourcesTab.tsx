import { useState } from 'react';
import { CheckCircle2, Radio, Zap } from 'lucide-react';
import { sendRuntimeMessage } from '../../core/messaging';
import type { DonateXMode, ExtensionSettings } from '../../core/types';
import { SecretInput } from './SecretInput';

interface SourcesTabProps {
  settings: ExtensionSettings;
  onChange: (next: ExtensionSettings) => void;
  onSimulate: (username: string, amount: number, message: string) => void;
}

const AVAILABLE_SOURCES = [
  { id: 'donatex', label: 'DonateX (donatex.gg)' },
] as const;

export function SourcesTab({ settings, onChange, onSimulate }: SourcesTabProps) {
  const [selectedSource, setSelectedSource] = useState<string>('donatex');
  const [testResult, setTestResult] = useState<string>('');

  const handleCheckConnection = async () => {
    setTestResult('Проверка подключения...');
    const res = await sendRuntimeMessage<{ ok: boolean; error?: string }>({
      type: 'TEST_API_CONNECTION',
      payload: { apiToken: settings.donatex.apiToken },
    });
    if (settings.donatex.mode === 'widget' || settings.donatex.mode === 'hybrid') {
      await sendRuntimeMessage({
        type: 'TEST_WIDGET_CONNECTION',
        payload: {
          widgetUrl: settings.donatex.widgetUrl,
          apiToken: settings.donatex.apiToken,
        },
      });
    }
    setTestResult(res.ok ? 'Токен верный! Подключение активно.' : `Ошибка: ${res.error}`);
  };

  return (
    <div className="card anim-enter">
      <div className="card-header">
        <span className="card-title">
          <Radio size={15} color="#1db954" />
          Источник донатов
        </span>
      </div>

      <div className="field">
        <label className="label">Сервис</label>
        <select
          className="select"
          value={selectedSource}
          onChange={(e) => setSelectedSource(e.target.value)}
        >
          {AVAILABLE_SOURCES.map((src) => (
            <option key={src.id} value={src.id}>
              {src.label}
            </option>
          ))}
        </select>
      </div>

      {selectedSource === 'donatex' && (
        <>
          <div className="field-row">
            <div className="field">
              <label className="label">Режим</label>
              <select
                className="select"
                value={settings.donatex.mode}
                onChange={(e) =>
                  onChange({
                    ...settings,
                    donatex: { ...settings.donatex, mode: e.target.value as DonateXMode },
                  })
                }
              >
                <option value="widget">SignalR (Live)</option>
                <option value="api">REST API</option>
                <option value="hybrid">Оба (Live + API)</option>
              </select>
            </div>

            <div className="field">
              <label className="label">Опрос API (сек)</label>
              <input
                className="input"
                type="number"
                min={30}
                disabled={settings.donatex.mode === 'widget'}
                value={settings.donatex.pollIntervalSec}
                onChange={(e) =>
                  onChange({
                    ...settings,
                    donatex: {
                      ...settings.donatex,
                      pollIntervalSec: Math.max(30, Number(e.target.value) || 45),
                    },
                  })
                }
              />
            </div>
          </div>

          <div className="field">
            <label className="label">API-токен (Настройки → API и доступ)</label>
            <SecretInput
              placeholder="Вставьте External Token..."
              value={settings.donatex.apiToken}
              ariaLabel="API-токен DonateX"
              onChange={(val) =>
                onChange({
                  ...settings,
                  donatex: { ...settings.donatex, apiToken: val },
                })
              }
            />
          </div>

          <div className="row-actions">
            <button type="button" className="btn btn--primary" onClick={handleCheckConnection}>
              <CheckCircle2 size={14} />
              Проверить
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() =>
                onSimulate('TestDonor', 100, 'роспись https://steamcommunity.com/id/gaben')
              }
            >
              <Zap size={13} />
              Тест
            </button>
          </div>
          {testResult && <div className="card-desc">{testResult}</div>}
        </>
      )}
    </div>
  );
}
