import { useState } from 'react';
import { ListTodo, Play, RotateCcw, Trash2, Zap } from 'lucide-react';
import type { QueueTask, TaskStatus } from '../../core/types';
import { maskStopWords } from '../../utils/stopwords';
import { bossAsciiArt } from '../assets/bossAssets';

interface QueueTabProps {
  queue: QueueTask[];
  maskEnabled: boolean;
  customStopWords: string[];
  onRetry: (taskId: string) => void;
  onDelete: (taskId: string) => void;
  onClearCompleted: () => void;
  onSimulate: (username: string, amount: number, message: string) => void;
}

const STATUS_LABELS: Record<TaskStatus, { label: string; cls: string }> = {
  pending: { label: 'Ждёт', cls: 'pill--amber' },
  processing: { label: 'В работе', cls: 'pill--green' },
  completed: { label: 'Готово', cls: 'pill--green' },
  rejected: { label: 'Отказ', cls: 'pill--muted' },
  failed: { label: 'Сбой', cls: 'pill--red' },
};

export function QueueTab({
  queue,
  maskEnabled,
  customStopWords,
  onRetry,
  onDelete,
  onClearCompleted,
  onSimulate,
}: QueueTabProps) {
  const [filter, setFilter] = useState<'all' | TaskStatus>('all');
  const [showManual, setShowManual] = useState(false);
  const [manualUser, setManualUser] = useState('TestDonor');
  const [manualAmount, setManualAmount] = useState(100);
  const [manualMessage, setManualMessage] = useState('роспись https://steamcommunity.com/id/gaben');

  const filtered = [...queue]
    .reverse()
    .filter((item) => (filter === 'all' ? true : item.status === filter));

  return (
    <div className="card queue-card anim-enter">
      <div className="card-header">
        <span className="card-title">
          <ListTodo size={14} color="#1db954" />
          Очередь ({queue.length})
        </span>
        <div className="row-actions">
          <button
            type="button"
            className="icon-btn"
            aria-label="Тестовый донат"
            title="Тестовый донат"
            onClick={() => setShowManual((v) => !v)}
          >
            <Zap size={13} />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="Очистить выполненные"
            title="Очистить готовые"
            onClick={onClearCompleted}
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      {showManual && (
        <div className="queue-item anim-enter">
          <div className="field-row">
            <div className="field">
              <label className="label">Ник</label>
              <input
                className="input"
                value={manualUser}
                onChange={(e) => setManualUser(e.target.value)}
              />
            </div>
            <div className="field">
              <label className="label">Сумма</label>
              <input
                className="input"
                type="number"
                value={manualAmount}
                onChange={(e) => setManualAmount(Number(e.target.value))}
              />
            </div>
          </div>
          <div className="field">
            <label className="label">Сообщение со ссылкой</label>
            <input
              className="input"
              value={manualMessage}
              onChange={(e) => setManualMessage(e.target.value)}
            />
          </div>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              onSimulate(manualUser, manualAmount, manualMessage);
              setShowManual(false);
            }}
          >
            <Play size={12} />
            Запустить тест
          </button>
        </div>
      )}

      <div className="filter-bar">
        {(
          [
            ['all', 'Все'],
            ['pending', 'Ждут'],
            ['completed', 'Готово'],
            ['rejected', 'Отказ'],
            ['failed', 'Сбой'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`filter-pill ${filter === key ? 'filter-pill--active' : ''}`}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="queue-empty-easter">
          <pre className="queue-empty-ascii" aria-hidden="true">
            {bossAsciiArt}
          </pre>
          <p className="queue-empty-caption">
            {queue.length === 0 ? 'Очередь пуста — ждём донаты...' : 'По этому фильтру пусто.'}
          </p>
        </div>
      ) : (
        <div className="queue-list">
          {filtered.map((task) => {
            const st = STATUS_LABELS[task.status];
            return (
              <div key={task.id} className="queue-item">
                <div className="queue-item-top">
                  <div className="queue-item-meta">
                    <span className={`pill ${st.cls}`}>{st.label}</span>
                    <span className="pill pill--muted">{task.platform.toUpperCase()}</span>
                    <strong>{maskStopWords(task.username, maskEnabled, customStopWords)}</strong>
                    <span className="card-desc">
                      {task.amount} {task.currency}
                    </span>
                  </div>
                  <div className="row-actions">
                    {(task.status === 'failed' || task.status === 'rejected') && (
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label="Повторить задачу"
                        title="Повторить"
                        onClick={() => onRetry(task.id)}
                      >
                        <RotateCcw size={12} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label="Удалить задачу"
                      title="Удалить"
                      onClick={() => onDelete(task.id)}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
                <div
                  className="queue-item-url"
                  title={maskStopWords(task.normalizedUrl, maskEnabled, customStopWords)}
                >
                  {maskStopWords(task.normalizedUrl, maskEnabled, customStopWords)}
                </div>
                {task.reason && <div className="queue-item-reason">{task.reason}</div>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
