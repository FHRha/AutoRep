import { Radio, Send } from 'lucide-react';
import type {
  PlatformAuthStatus,
  PlatformWorkerState,
  SourceHealthStatus,
} from '../../core/types';

interface StatusBarProps {
  health: SourceHealthStatus;
  auth: Record<string, PlatformAuthStatus>;
  workers: Record<string, PlatformWorkerState>;
  onResetPause: (platform: string) => void;
}

function formatCountdown(until?: number): string {
  if (!until) return '';
  const diffMs = until - Date.now();
  if (diffMs <= 0) return 'скоро';
  const totalMin = Math.ceil(diffMs / 60_000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}ч ${m}м` : `${m}м`;
}

export function StatusBar({
  health,
  auth,
  workers,
  onResetPause,
}: StatusBarProps) {
  const widgetDot =
    health.widget.state === 'online'
      ? 'status-dot--green'
      : health.widget.state === 'reconnecting' || health.widget.state === 'connecting'
        ? 'status-dot--amber'
        : health.widget.state === 'error'
          ? 'status-dot--red'
          : 'status-dot--muted';

  const apiDot =
    health.api.state === 'ok'
      ? 'status-dot--green'
      : health.api.state === 'error'
        ? 'status-dot--red'
        : 'status-dot--muted';

  const steamAuth = auth.steam;
  const vkAuth = auth.vk;
  const pausedWorkers = Object.entries(workers).filter(
    ([, st]) => st.pausedUntil && st.pausedUntil > Date.now(),
  );

  return (
    <div className="card" style={{ padding: '10px 12px', gap: 8 }}>
      <div className="status-grid">
        <div className="status-tile" title={health.widget.error || 'Real-time SignalR'}>
          <span className="status-tile-label">
            <Radio size={14} />
            <span>SignalR</span>
          </span>
          <span className="status-tile-right">
            <span className="status-tile-val">
              {health.widget.state === 'online'
                ? 'Online'
                : health.widget.state === 'reconnecting'
                  ? 'Sync'
                  : health.widget.state === 'error'
                    ? 'Ошибка'
                    : 'Off'}
            </span>
            <span className={`status-dot ${widgetDot}`} />
          </span>
        </div>

        <div className="status-tile" title={health.api.error || 'REST API'}>
          <span className="status-tile-label">
            <Radio size={14} />
            <span>API</span>
          </span>
          <span className="status-tile-right">
            <span className="status-tile-val">
              {health.api.state === 'ok'
                ? 'OK'
                : health.api.state === 'error'
                  ? 'Ошибка'
                  : 'Ждёт'}
            </span>
            <span className={`status-dot ${apiDot}`} />
          </span>
        </div>

        <a
          href="https://steamcommunity.com"
          target="_blank"
          rel="noreferrer"
          className="status-tile status-tile--clickable"
          style={{ textDecoration: 'none' }}
          title={steamAuth?.detail || 'Открыть Steam'}
        >
          <span className="status-tile-label">
            <Send size={14} />
            <span>Steam</span>
          </span>
          <span className="status-tile-right">
            <span className="status-tile-val">
              {steamAuth?.authenticated ? 'Вошёл' : 'Войти'}
            </span>
            <span
              className={`status-dot ${steamAuth?.authenticated ? 'status-dot--green' : 'status-dot--red'}`}
            />
          </span>
        </a>

        <a
          href="https://vk.com"
          target="_blank"
          rel="noreferrer"
          className="status-tile status-tile--clickable"
          style={{ textDecoration: 'none' }}
          title={vkAuth?.detail || 'Открыть ВКонтакте'}
        >
          <span className="status-tile-label">
            <Send size={14} />
            <span>ВК</span>
          </span>
          <span className="status-tile-right">
            <span className="status-tile-val">
              {vkAuth?.authenticated ? 'Вошёл' : 'Войти'}
            </span>
            <span
              className={`status-dot ${vkAuth?.authenticated ? 'status-dot--green' : 'status-dot--red'}`}
            />
          </span>
        </a>
      </div>

      {pausedWorkers.length > 0 && (
        <div className="queue-list">
          {pausedWorkers.map(([platform, st]) => (
            <div key={platform} className="queue-item">
              <div className="queue-item-top">
                <span className="pill pill--amber">
                  {platform.toUpperCase()} пауза ({formatCountdown(st.pausedUntil)})
                </span>
                <div className="row-actions">
                  {st.actionUrl && (
                    <a
                      href={st.actionUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn--ghost"
                    >
                      Открыть
                    </a>
                  )}
                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={() => onResetPause(platform)}
                  >
                    Сброс
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
