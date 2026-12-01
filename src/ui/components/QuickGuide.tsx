import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ExternalLink,
  Radio,
  RefreshCw,
  Send,
  Zap,
} from 'lucide-react';
import type { ExtensionSettings, PlatformAuthStatus } from '../../core/types';
import { SecretInput } from './SecretInput';

interface QuickGuideProps {
  settings: ExtensionSettings;
  auth: Record<string, PlatformAuthStatus>;
  onUpdateSettings: (next: ExtensionSettings) => void;
  onRefreshAuth: () => void;
  onQuickTest: () => void;
  onFinish: () => void;
}

export function QuickGuide({
  settings,
  auth,
  onUpdateSettings,
  onRefreshAuth,
  onQuickTest,
  onFinish,
}: QuickGuideProps) {
  const [step, setStep] = useState<0 | 1 | 2>(0);

  const steamOk = Boolean(auth.steam?.authenticated);
  const vkOk = Boolean(auth.vk?.authenticated);

  return (
    <div className="wizard-shell anim-enter" key={step}>
      <div className="wizard-progress">
        <div className="wizard-dots" aria-label={`Шаг ${step + 1} из 3`}>
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className={`wizard-dot ${
                i === step ? 'wizard-dot--active' : i < step ? 'wizard-dot--done' : ''
              }`}
            />
          ))}
        </div>
        <button type="button" className="btn btn--ghost" onClick={onFinish}>
          Пропустить
        </button>
      </div>

      {step === 0 && (
        <div className="wizard-body anim-enter">
          <div className="wizard-hero">
            <div className="wizard-icon">
              <Radio size={20} />
            </div>
            <div>
              <div className="wizard-title">1. Подключи DonateX</div>
              <div className="wizard-sub">
                Возьми External Token в DonateX (Настройки → API и доступ)
              </div>
            </div>
          </div>

          <div className="field">
            <label className="label">API-токен (External Token)</label>
            <SecretInput
              placeholder="Вставьте External Token..."
              value={settings.donatex.apiToken}
              ariaLabel="API-токен DonateX"
              onChange={(val) =>
                onUpdateSettings({
                  ...settings,
                  donatex: { ...settings.donatex, apiToken: val },
                })
              }
            />
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="wizard-body anim-enter">
          <div className="wizard-hero">
            <div className="wizard-icon">
              <Send size={20} />
            </div>
            <div>
              <div className="wizard-title">2. Войди в аккаунты</div>
              <div className="wizard-sub">Открой сайты и войди — расширение само подхватит сессии</div>
            </div>
          </div>

          <div className="queue-list">
            <div className="queue-item">
              <div className="queue-item-top">
                <div className="queue-item-meta">
                  <span className={`status-dot ${steamOk ? 'status-dot--green' : 'status-dot--red'}`} />
                  <strong>Steam</strong>
                  <span className={`pill ${steamOk ? 'pill--green' : 'pill--muted'}`}>
                    {steamOk ? 'Готово' : 'Нет входа'}
                  </span>
                </div>
                <a
                  href="https://steamcommunity.com"
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn--secondary"
                >
                  Открыть
                  <ExternalLink size={12} />
                </a>
              </div>
            </div>

            <div className="queue-item">
              <div className="queue-item-top">
                <div className="queue-item-meta">
                  <span className={`status-dot ${vkOk ? 'status-dot--green' : 'status-dot--red'}`} />
                  <strong>ВКонтакте</strong>
                  <span className={`pill ${vkOk ? 'pill--green' : 'pill--muted'}`}>
                    {vkOk ? 'Готово' : 'Нет токена'}
                  </span>
                </div>
                <a
                  href="https://vk.com"
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn--secondary"
                >
                  Открыть
                  <ExternalLink size={12} />
                </a>
              </div>
            </div>
          </div>

          <button type="button" className="btn btn--ghost" onClick={onRefreshAuth}>
            <RefreshCw size={12} />
            Проверить вход
          </button>
        </div>
      )}

      {step === 2 && (
        <div className="wizard-body anim-enter">
          <div className="wizard-hero">
            <div className="wizard-icon">
              <Zap size={20} />
            </div>
            <div>
              <div className="wizard-title">3. Всё готово!</div>
              <div className="wizard-sub">Нажми тест, чтобы проверить роспись, или сразу начни работу</div>
            </div>
          </div>

          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => {
              onQuickTest();
              onFinish();
            }}
          >
            <Zap size={13} />
            Отправить тестовый донат
          </button>
        </div>
      )}

      <div className="wizard-footer">
        {step > 0 ? (
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => setStep((s) => (s - 1) as 0 | 1 | 2)}
          >
            <ArrowLeft size={13} />
            Назад
          </button>
        ) : (
          <span />
        )}

        {step < 2 ? (
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => setStep((s) => (s + 1) as 0 | 1 | 2)}
          >
            Далее
            <ArrowRight size={13} />
          </button>
        ) : (
          <button type="button" className="btn btn--primary" onClick={onFinish}>
            <Check size={13} />
            Начать работу
          </button>
        )}
      </div>
    </div>
  );
}
