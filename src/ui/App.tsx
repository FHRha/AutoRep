import { useCallback, useEffect, useState } from 'react';
import {
  ExternalLink,
  HelpCircle,
  ListTodo,
  MessageSquareText,
  Radio,
  RefreshCw,
  Send,
  Settings,
} from 'lucide-react';
import { DEFAULT_SETTINGS } from '../config/defaults';
import { sendRuntimeMessage } from '../core/messaging';
import { storage } from '../core/storage';
import type {
  ExtensionSettings,
  PlatformAuthStatus,
  PlatformWorkerState,
  QueueTask,
  SourceHealthStatus,
} from '../core/types';
import { bossAsciiArt } from './assets/bossAssets';
import { BrandLogo } from './components/BrandLogo';
import { PlatformsTab } from './components/PlatformsTab';
import { QueueTab } from './components/QueueTab';
import { QuickGuide } from './components/QuickGuide';
import { SecretModal } from './components/SecretModal';
import { SettingsTab } from './components/SettingsTab';
import { SourcesTab } from './components/SourcesTab';
import { StatusBar } from './components/StatusBar';
import { TemplatesTab } from './components/TemplatesTab';

type TabId = 'queue' | 'sources' | 'platforms' | 'templates' | 'settings';

const TAB_TITLES: Record<TabId, string> = {
  queue: 'Очередь',
  sources: 'Источники',
  platforms: 'Платформы',
  templates: 'Шаблоны',
  settings: 'Настройки',
};

interface AppProps {
  variant: 'popup' | 'options';
}

export function App({ variant }: AppProps) {
  const [tab, setTab] = useState<TabId>('queue');
  const [showGuide, setShowGuide] = useState<boolean>(true);
  const [showSecret, setShowSecret] = useState<boolean>(false);
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [queue, setQueue] = useState<QueueTask[]>([]);
  const [health, setHealth] = useState<SourceHealthStatus>({
    widget: { state: 'offline' },
    api: { state: 'idle' },
  });
  const [auth, setAuth] = useState<Record<string, PlatformAuthStatus>>({});
  const [workers, setWorkers] = useState<Record<string, PlatformWorkerState>>({});

  const loadAll = useCallback(async () => {
    const [s, q, h, a, w, uiState] = await Promise.all([
      storage.getSettings(),
      storage.getQueue(),
      storage.getSourceHealth(),
      storage.getAuthStatuses(),
      storage.getWorkerStates(),
      chrome.storage.local.get(['guideDismissed', 'lastTab']),
    ]);
    setSettings(s);
    setQueue(q);
    setHealth(h);
    setAuth(a);
    setWorkers(w);
    if (uiState.guideDismissed === true) {
      setShowGuide(false);
    }
    if (
      uiState.lastTab === 'queue' ||
      uiState.lastTab === 'sources' ||
      uiState.lastTab === 'platforms' ||
      uiState.lastTab === 'templates' ||
      uiState.lastTab === 'settings'
    ) {
      setTab(uiState.lastTab);
    }
  }, []);

  useEffect(() => {
    console.log(
      `%cБОСС 42 // AutoRep\n%c${bossAsciiArt}`,
      'color: #1db954; font-weight: bold; font-size: 14px;',
      'color: #1db954; font-family: monospace; font-size: 6px; line-height: 1.05;',
    );
  }, []);

  useEffect(() => {
    void loadAll();
    const listener = () => {
      void loadAll();
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, [loadAll]);

  const selectTab = (nextTab: TabId) => {
    setTab(nextTab);
    void chrome.storage.local.set({ lastTab: nextTab });
  };

  const handleSettingsChange = async (next: ExtensionSettings) => {
    setSettings(next);
    await storage.saveSettings(next);
    await sendRuntimeMessage({ type: 'SETTINGS_UPDATED' });
  };

  const handleRefreshAuth = async () => {
    const statuses = await sendRuntimeMessage<Record<string, PlatformAuthStatus>>({
      type: 'REFRESH_AUTH_STATUSES',
    });
    setAuth(statuses);
  };

  const handleSimulate = async (username: string, amount: number, message: string) => {
    await sendRuntimeMessage({
      type: 'SIMULATE_DONATION',
      payload: { username, amount, message },
    });
    selectTab('queue');
  };

  const toggleGuide = async () => {
    const next = !showGuide;
    setShowGuide(next);
    await chrome.storage.local.set({ guideDismissed: !next });
  };

  return (
    <div className={`app-shell app-shell--${variant}`}>
      {variant === 'options' && (
        <pre className="options-ascii-bg" aria-hidden="true">
          {bossAsciiArt}
        </pre>
      )}

      <header className="topbar">
        <div className="brand">
          <BrandLogo size={28} onLongPress={() => setShowSecret(true)} />
          <div>
            <div className="brand-title">AutoRep</div>
            <div className="brand-sub">{showGuide ? 'Быстрый старт' : TAB_TITLES[tab]}</div>
          </div>
        </div>

        <div className="row-actions">
          <button
            type="button"
            className="icon-btn"
            aria-label="Проверить сессии"
            title="Проверить сессии"
            onClick={() => void handleRefreshAuth()}
          >
            <RefreshCw size={15} />
          </button>

          <button
            type="button"
            className={`icon-btn ${showGuide ? 'icon-btn--active' : ''}`}
            aria-label="Показать или скрыть гайд"
            title="Гайд"
            onClick={() => void toggleGuide()}
          >
            <HelpCircle size={15} />
          </button>

          {variant === 'popup' && (
            <button
              type="button"
              className="icon-btn"
              aria-label="Открыть в отдельной вкладке"
              title="На всю страницу"
              onClick={() => chrome.runtime.openOptionsPage()}
            >
              <ExternalLink size={15} />
            </button>
          )}
        </div>
      </header>

      {showGuide ? (
        <QuickGuide
          settings={settings}
          auth={auth}
          onUpdateSettings={(next) => void handleSettingsChange(next)}
          onRefreshAuth={() => void handleRefreshAuth()}
          onQuickTest={() =>
            void handleSimulate('TestDonor', 100, 'роспись https://steamcommunity.com/id/gaben')
          }
          onFinish={() => void toggleGuide()}
        />
      ) : (
        <>
          <main className="main-content">
            {tab === 'queue' && (
              <>
                <StatusBar
                  health={health}
                  auth={auth}
                  workers={workers}
                  onResetPause={(platform) =>
                    void sendRuntimeMessage({
                      type: 'RESET_PLATFORM_PAUSE',
                      payload: { platform },
                    })
                  }
                />
                <QueueTab
                  queue={queue}
                  maskEnabled={settings.filters.maskStopWords}
                  customStopWords={settings.filters.customStopWords}
                  onRetry={(taskId) =>
                    void sendRuntimeMessage({ type: 'RETRY_TASK', payload: { taskId } })
                  }
                  onDelete={(taskId) =>
                    void sendRuntimeMessage({ type: 'DELETE_TASK', payload: { taskId } })
                  }
                  onClearCompleted={() =>
                    void sendRuntimeMessage({
                      type: 'CLEAR_QUEUE',
                      payload: { status: 'completed' },
                    })
                  }
                  onSimulate={handleSimulate}
                />
              </>
            )}

            {tab === 'sources' && (
              <SourcesTab
                settings={settings}
                onChange={(next) => void handleSettingsChange(next)}
                onSimulate={handleSimulate}
              />
            )}

            {tab === 'platforms' && (
              <PlatformsTab
                settings={settings}
                onChange={(next) => void handleSettingsChange(next)}
              />
            )}

            {tab === 'templates' && (
              <TemplatesTab
                settings={settings}
                onChange={(next) => void handleSettingsChange(next)}
              />
            )}

            {tab === 'settings' && (
              <SettingsTab
                settings={settings}
                onChange={(next) => void handleSettingsChange(next)}
                onOpenGuide={() => void toggleGuide()}
                onClearAllQueue={() => void sendRuntimeMessage({ type: 'CLEAR_QUEUE' })}
                showOptionsLink={variant === 'popup'}
              />
            )}
          </main>

          <nav className="nav-tabs" aria-label="Разделы">
            <button
              type="button"
              className={`tab-btn ${tab === 'queue' ? 'tab-btn--active' : ''}`}
              aria-label="Очередь"
              title="Очередь"
              onClick={() => selectTab('queue')}
            >
              <ListTodo size={20} />
            </button>
            <button
              type="button"
              className={`tab-btn ${tab === 'sources' ? 'tab-btn--active' : ''}`}
              aria-label="Источники"
              title="Источники"
              onClick={() => selectTab('sources')}
            >
              <Radio size={20} />
            </button>
            <button
              type="button"
              className={`tab-btn ${tab === 'platforms' ? 'tab-btn--active' : ''}`}
              aria-label="Платформы"
              title="Платформы"
              onClick={() => selectTab('platforms')}
            >
              <Send size={20} />
            </button>
            <button
              type="button"
              className={`tab-btn ${tab === 'templates' ? 'tab-btn--active' : ''}`}
              aria-label="Шаблоны"
              title="Шаблоны"
              onClick={() => selectTab('templates')}
            >
              <MessageSquareText size={20} />
            </button>
            <button
              type="button"
              className={`tab-btn ${tab === 'settings' ? 'tab-btn--active' : ''}`}
              aria-label="Настройки"
              title="Настройки"
              onClick={() => selectTab('settings')}
            >
              <Settings size={20} />
            </button>
          </nav>
        </>
      )}

      {showSecret && <SecretModal onClose={() => setShowSecret(false)} />}
    </div>
  );
}
